"""INTRO1 자동 품질 지표(호스트 python3 + numpy + PIL). 매 렌더 후 실행.

usage: nice -n 19 python3 tools/intro3d/frame_metrics.py --frames out/intro1/frames --tag r1 \
          [--hub out/uiq4/after_hub_idle_1280x720.png] [--camera out/intro1/camera_path.json] [--audit out/intro1/deform_audit.json]
출력: out/intro1/metrics_<tag>.csv(프레임별) · out/intro1/metrics_<tag>.json(요약·위반 목록)
지표: ① 휘도 Δ ② 프레임 차(MAD)·정지 구간 떨림·홀드 동일성 ③ 에지 고주파 진동(타일별 2차 차분) ④ 그라디언트 밴딩
      ⑤ 카메라 경로 속도·가속 연속성(타임라인 직접, JS 경로와 교차 검증) ⑥ 변형 감사(NaN·늘어남·가는 조각) ⑦ 컷 프레임 정합
      + 보라/마젠타 비율(trip32 최근접) · 팔레트 일치율 · 마지막 프레임↔게임 첫 장면 SSIM/히스토그램 거리
"""
import argparse, csv, json, math, os, sys
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(__file__))
from timeline_eval import eval_track, camera, cut_frames  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
TRIP32 = ['#05030f', '#120a2a', '#1d1446', '#2a1f6b', '#3b2d8f', '#4a1a5c', '#2b0f3a', '#7a1f6e', '#c92c9a', '#ff4fd8', '#ffa6ec', '#0f5a7a', '#1aa0c8', '#34f0ff', '#9af6ff', '#2a6a1f', '#5fbf1e', '#a4f52a', '#d9ff85', '#7a4fe0', '#a673ff', '#cfb5ff', '#8a2a1a', '#e0501e', '#ff8a3a', '#ffc48a', '#d9a01a', '#ffe03a', '#fff7b0', '#5a5478', '#9a93b8', '#f2eefa']
PAL = np.array([[int(h[1:3], 16), int(h[3:5], 16), int(h[5:7], 16)] for h in TRIP32], dtype=np.float32)
BG, PURPLE, MAGENTA = {0, 1, 2}, {3, 4, 6, 19, 20, 21}, {5, 7, 8, 9, 10}

# 임계값(근거는 docs/INTRO3D.md §지표)
T_LUM = 2.0        # ① 평균 휘도 Δ(0..255)
T_MAD_POP = 2.5    # ② MAD 가 이웃 중앙값의 몇 배면 튐
T_MAD_MIN = 1.2    # ② 튐 판정 최소 MAD
T_STATIC = 0.05    # ② 정지 구간 MAD 상한
T_OSC = 0.12       # ③ 타일 고주파 왕복 변화/평균
T_BAND = 0.5       # ④ 얕은 그라디언트에서 2레벨 이상 단차 비율 상한
T_ACC = 1e-6       # ⑤ 가속 좌우 극한 차(m/frame², h=1e-3 수치 미분 잡음 ~1e-8 의 100배)
T_STRETCH = 60.0   # ⑥ 변 늘어남 비 상한(녹기 전 대비)
T_AXIS = 0.08      # ⑥ 정점–링 중심 거리 상한(m) — 넘으면 떠 있는 조각


def luma(a):
    return a[..., 0] * 0.2126 + a[..., 1] * 0.7152 + a[..., 2] * 0.0722


def box_down(y, k):
    h, w = y.shape[0] // k * k, y.shape[1] // k * k
    return y[:h, :w].reshape(h // k, k, w // k, k).mean(axis=(1, 3))


def classify(a, step=4):
    s = a[::step, ::step].reshape(-1, 3).astype(np.float32)
    d = ((s[:, None, :] - PAL[None, :, :]) ** 2).sum(-1)
    idx = d.argmin(1)
    exact = (d.min(1) == 0).mean()
    return np.bincount(idx, minlength=32), float(exact)


def tile_hf(y2, gx=16, gy=9):
    lap = np.abs(4 * y2[1:-1, 1:-1] - y2[:-2, 1:-1] - y2[2:, 1:-1] - y2[1:-1, :-2] - y2[1:-1, 2:])
    h, w = lap.shape
    th, tw = h // gy, w // gx
    return lap[:th * gy, :tw * gx].reshape(gy, th, gx, tw).mean(axis=(1, 3)).ravel()


def banding(g, ts=120):
    """밴딩 = 얕은 그라디언트(평균 경사 < 0.6 레벨/px, 범위 ≥ 6)에서 0 아닌 이웃 차의 절반 넘게가 2레벨 이상 건너뜀.
    (8비트 양자화된 매끈한 그라디언트는 1레벨 단차만 생긴다. 가파른 부드러운 경계는 경사 조건으로 제외)"""
    worst, count = 0.0, 0
    H, W = g.shape
    for y in range(0, H - ts + 1, ts):
        for x in range(0, W - ts + 1, ts):
            t = g[y:y + ts, x:x + ts].astype(np.int16)
            dx = np.abs(np.diff(t, axis=1)); dy = np.abs(np.diff(t, axis=0))
            if dx.mean() + dy.mean() > 0.6 or max(np.percentile(dx, 99.5), np.percentile(dy, 99.5)) > 4:
                continue
            if np.percentile(t, 98) - np.percentile(t, 2) < 6:
                continue
            d = np.concatenate([dx[dx > 0], dy[dy > 0]])
            if d.size < 50:
                continue
            r = float((d >= 2).mean())
            worst = max(worst, r)
            if r > T_BAND:
                count += 1
    return worst, count


def ssim(a, b, k=7):
    a = a.astype(np.float64); b = b.astype(np.float64)
    def blur(x):
        c = np.cumsum(np.cumsum(np.pad(x, ((1, 0), (1, 0))), 0), 1)
        return (c[k:, k:] - c[:-k, k:] - c[k:, :-k] + c[:-k, :-k]) / (k * k)
    mu_a, mu_b = blur(a), blur(b)
    saa, sbb, sab = blur(a * a) - mu_a ** 2, blur(b * b) - mu_b ** 2, blur(a * b) - mu_a * mu_b
    C1, C2 = (0.01 * 255) ** 2, (0.03 * 255) ** 2
    m = ((2 * mu_a * mu_b + C1) * (2 * sab + C2)) / ((mu_a ** 2 + mu_b ** 2 + C1) * (saa + sbb + C2))
    return float(m.mean())


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--frames', default='out/intro1/frames')
    ap.add_argument('--tag', default='latest')
    ap.add_argument('--hub', default='out/uiq4/after_hub_idle_1280x720.png')
    ap.add_argument('--camera', default='out/intro1/camera_path.json')
    ap.add_argument('--audit', default='out/intro1/deform_audit.json')
    ap.add_argument('--range', default='out/intro1/deform_range.json')
    ap.add_argument('--timeline', default='assets/intro3d/timeline.json')
    a = ap.parse_args()
    tl = json.load(open(os.path.join(ROOT, a.timeline)))
    N = tl['meta']['frames']
    cuts = cut_frames(tl)
    shot_start = {s['start']: s for s in tl['shots']}
    flick = set()
    for ev in tl['flicker']:
        for f in ev['frames']:
            flick.add(f)
        flick.add(max(ev['frames']) + 1)  # 복귀 프레임
        flick.add(max(ev['frames']) + 2)  # 복귀 둘째 프레임(이득이 2단으로 돌아옴)
    steps = {s['frame'] for s in tl['intendedSteps']}
    excused = set(cuts) | flick | steps
    post_q = min(steps)  # 이후는 의도된 포스터화

    def shot_of(n):
        for s in tl['shots']:
            if s['start'] <= n <= s['end']:
                return s['id']

    rows, prev, prev_hist, hfs = [], None, None, []
    pm_by_shot = {}
    for n in range(N):
        fp = os.path.join(ROOT, a.frames, f'f_{n:04d}.png')
        im = np.asarray(Image.open(fp).convert('RGB'))
        y = luma(im.astype(np.float32))
        yd = box_down(y, 4)
        hist = np.histogram(y, bins=32, range=(0, 256))[0].astype(np.float64)
        hist /= hist.sum()
        L = float(y.mean())
        r = {'frame': n, 'shot': shot_of(n), 'L': round(L, 3)}
        if prev is not None:
            r['dL'] = round(L - prev['L'], 3)
            r['mad'] = round(float(np.abs(yd - prev['yd']).mean()), 4)
            r['chi2'] = round(float(((hist - prev_hist) ** 2 / (hist + prev_hist + 1e-9)).sum() / 2), 4)
        else:
            r['dL'], r['mad'], r['chi2'] = 0.0, 0.0, 0.0
        hfs.append(tile_hf(box_down(y, 2)))
        bw, bc = banding(im[..., 1]) if n < post_q else (0.0, 0)
        r['band_worst'], r['band_tiles'] = round(bw, 3), bc
        cnt, exact = classify(im)
        tot = cnt.sum(); bg = sum(cnt[i] for i in BG)
        pm = sum(cnt[i] for i in PURPLE | MAGENTA)
        r['pm_nobg'] = round(float(pm / max(tot - bg, 1)), 4)
        r['purple_nobg'] = round(float(sum(cnt[i] for i in PURPLE) / max(tot - bg, 1)), 4)
        r['pal_exact'] = round(exact, 4)
        # 지각 기준 보라: HSV 색상 255–330°, 채도 > 0.25, 명도 > 0.12 인 픽셀 / 명도 > 0.12 픽셀(trip32 최근접은 청회색도 보라로 분류해 과대평가)
        hs = im[::4, ::4].reshape(-1, 3).astype(np.float32) / 255
        mx, mn = hs.max(1), hs.min(1)
        sat = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-6), 0)
        rr, gg, bb = hs[:, 0], hs[:, 1], hs[:, 2]
        dlt = np.maximum(mx - mn, 1e-6)
        hue = np.where(mx == rr, ((gg - bb) / dlt) % 6, np.where(mx == gg, (bb - rr) / dlt + 2, (rr - gg) / dlt + 4)) * 60
        lit = mx > 0.12
        r['purple_hue'] = round(float(((hue >= 255) & (hue <= 330) & (sat > 0.25) & lit).sum() / max(lit.sum(), 1)), 4)
        pm_by_shot.setdefault(r['shot'] + '_hue', []).append(r['purple_hue'])
        pm_by_shot.setdefault(r['shot'], []).append(r['pm_nobg'])
        rows.append(r)
        prev, prev_hist = {'L': L, 'yd': yd}, hist
        if n == N - 2:
            last2 = im.copy()
        if n == N - 1:
            last = im.copy()
    hfs = np.array(hfs)
    for n in range(N):
        if 0 < n < N - 1:
            # 진동 = 타일 고주파 에너지가 n-1→n→n+1 에서 부호를 바꿔 오갈 때의 작은 쪽 변화량(내용 이동처럼 한 방향 변화는 0)
            d0, d1 = hfs[n] - hfs[n - 1], hfs[n + 1] - hfs[n]
            flip = (d0 * d1) < 0
            amp = np.where(flip, np.minimum(np.abs(d0), np.abs(d1)), 0.0) / (hfs[n - 1:n + 2].mean(0) + 1.0)
            rows[n]['osc'] = round(float(amp.max()), 4)
        else:
            rows[n]['osc'] = 0.0

    # ① 휘도
    lum_all = [r['frame'] for r in rows if abs(r['dL']) > T_LUM]
    # 이름 있는 의도 변화 구간: 그 안에서 dL 부호가 한 방향(단조)일 때만 ① 예외 — 왕복(깜빡임)은 여전히 위반
    monotone_ok = set()
    for ch in tl.get('intendedChanges', []):
        a0, a1 = ch['frames']
        ds = [rows[f]['dL'] for f in range(a0, a1 + 1)]
        if all(d <= 0.05 for d in ds) or all(d >= -0.05 for d in ds):
            monotone_ok |= set(range(a0, a1 + 1))
    lum_bad = [f for f in lum_all if f not in excused and f not in monotone_ok]
    # ② MAD 튐 + 정지 구간
    mads = np.array([r['mad'] for r in rows])
    pop_all, pop_bad = [], []
    for n in range(1, N):
        w = np.concatenate([mads[max(1, n - 4):n], mads[n + 1:n + 5]])
        med = float(np.median(w)) if w.size else 0
        if mads[n] > T_MAD_MIN and mads[n] > T_MAD_POP * max(med, 0.2):
            pop_all.append(n)
            if n not in excused:
                pop_bad.append(n)
    names = list(tl['tracks'].keys())
    static = []
    for n in range(1, N):
        same = all(eval_track(tl['tracks'][k], n) == eval_track(tl['tracks'][k], n - 1) for k in names)
        shake = eval_track(tl['tracks']['cam.shake'], n) != 0 or eval_track(tl['tracks']['hand.tremor'], n) != 0 and eval_track(tl['tracks']['hand.visible'], n) > 0.5
        if same and not shake and n not in flick and n not in steps and n not in cuts:
            static.append(n)
    static_bad = [n for n in static if mads[n] > T_STATIC]
    hold = tl['holdFrames']
    hold_same = bool(np.array_equal(last2, last)) if hold == [N - 2, N - 1] else None
    # ③ 고주파 진동
    near = set()
    for e in excused:
        near |= {e - 1, e, e + 1}
    osc_all = [r['frame'] for r in rows if r['osc'] > T_OSC]
    osc_bad = [f for f in osc_all if f not in near]
    # ④ 밴딩
    band_bad = [r['frame'] for r in rows if r['band_tiles'] > 0]
    # ⑤ 카메라 연속성(타임라인 직접)
    def cam_vec(f):
        c = camera(tl, f)
        return np.array(c['pos'] + c['target'] + [c['fov'] / 100.0] + [x / 100.0 for x in c['rot']] + [c['ortho']])
    h = 1e-3
    acc_jumps, vel_jumps, worst_acc = [], [], 0.0
    test_frames = set(range(1, N - 1))
    for tr in tl['tracks'].values():
        for k in tr['keys']:
            test_frames.add(k[0])
    for f in sorted(test_frames):
        if f in cuts or f <= 0 or f >= N - 1:
            continue
        p0, pm1, pm2, pp1, pp2 = cam_vec(f), cam_vec(f - h), cam_vec(f - 2 * h), cam_vec(f + h), cam_vec(f + 2 * h)
        vl, vr = (p0 - pm1) / h, (pp1 - p0) / h
        al, ar = (p0 - 2 * pm1 + pm2) / h ** 2, (pp2 - 2 * pp1 + p0) / h ** 2
        dj = float(np.abs(ar - al).max())
        if dj > T_ACC:
            # h 를 1/10 로 줄여 다시 잰다: 가속 불연속이면 그대로, 저크 불연속(C2 유지)이면 h 에 비례해 줄어든다
            g = h / 10
            q0, qm1, qm2, qp1, qp2 = cam_vec(f), cam_vec(f - g), cam_vec(f - 2 * g), cam_vec(f + g), cam_vec(f + 2 * g)
            dj2 = float(np.abs((qp2 - 2 * qp1 + q0) / g ** 2 - (q0 - 2 * qm1 + qm2) / g ** 2).max())
            if dj2 > 0.5 * dj:
                acc_jumps.append((f, dj, dj2))
            dj = dj2
        worst_acc = max(worst_acc, dj)
        if float(np.abs(vr - vl).max()) > 1e-5:
            vel_jumps.append(f)
    # 수치 미분 잡음 기준: h=1e-3 에서 C2 함수의 좌우 극한 차는 O(h·jerk) ≈ 1e-8 — 카메라 가속 자체가 ~1e-4 라 1e-6 이면 불연속을 놓치지 않는다
    # ⑤b 넘침: qh 트랙이 이웃 두 키 값 범위를 벗어나는지(0.1 프레임 간격 표본)
    overshoot = []
    for name, tr in tl['tracks'].items():
        if tr.get('interp', 'qh') != 'qh':
            continue
        ks = tr['keys']
        for i in range(len(ks) - 1):
            if len(ks[i + 1]) > 2 and ks[i + 1][2].get('cut'):
                continue
            v0, v1 = ks[i][1], ks[i + 1][1]
            comps = range(len(v0)) if isinstance(v0, list) else [-1]
            for c in comps:
                lo = min(v0 if c < 0 else v0[c], v1 if c < 0 else v1[c]) - 1e-9
                hi = max(v0 if c < 0 else v0[c], v1 if c < 0 else v1[c]) + 1e-9
                f = ks[i][0]
                while f < ks[i + 1][0]:
                    v = eval_track(tr, f)
                    x = v if c < 0 else v[c]
                    if x < lo or x > hi:
                        overshoot.append((name, round(f, 1), c)); break
                    f += 0.1
    cam_js = None
    if os.path.exists(os.path.join(ROOT, a.camera)):
        js = json.load(open(os.path.join(ROOT, a.camera)))
        cam_js = max(max(abs(js[i]['pos'][k] - camera(tl, i)['pos'][k]) for k in range(3)) for i in range(N))
    # ⑥ 변형 감사
    audit = None
    if os.path.exists(os.path.join(ROOT, a.audit)):
        ar_ = json.load(open(os.path.join(ROOT, a.audit)))
        hand_rows = [x for x in ar_ if x.get('hand')]
        audit = {
            'frames': len(hand_rows),
            'nan': sum(x['nan'] for x in hand_rows),
            'max_stretch': max(x['maxRatio'] for x in hand_rows),
            'max_stretch_frame': max(hand_rows, key=lambda x: x['maxRatio'])['frame'],
            'max_edge_m': max(x['maxEdge'] for x in hand_rows),
            'max_slivers': max(x['slivers'] for x in hand_rows),
            'stretch_over_limit': [x['frame'] for x in hand_rows if x['maxRatio'] > T_STRETCH],
            'max_axis_dist_m': max(x.get('maxAxisDist', 0) for x in hand_rows),
            'stray_vertex_frames': [x['frame'] for x in hand_rows if x.get('maxAxisDist', 0) > T_AXIS],
        }
    rng = json.load(open(os.path.join(ROOT, a.range))) if os.path.exists(os.path.join(ROOT, a.range)) else None
    # ⑦ 컷 검출
    detected = [r['frame'] for r in rows if r['mad'] > 12 and r['chi2'] > 0.05 and r['frame'] not in (flick | steps)]
    expected = [s['start'] for s in tl['shots'] if s['cutIn'] and s['start'] > 0]
    # 이음 평가: 마지막 프레임 vs 게임 첫 장면(허브 캡처 640×360 → ×3 최근접)
    seam = None
    hubp = os.path.join(ROOT, a.hub)
    if os.path.exists(hubp):
        hub = Image.open(hubp).convert('RGB').resize((640, 360), Image.NEAREST)
        lst = Image.fromarray(last).resize((640, 360), Image.BOX)
        hub_up = np.asarray(hub.resize((1920, 1080), Image.NEAREST))
        ya, yb = luma(np.asarray(lst).astype(np.float32)), luma(np.asarray(hub).astype(np.float32))
        ch, _ = classify(np.asarray(hub), 1)
        cl, _ = classify(np.asarray(lst), 1)
        ph, pl = ch / ch.sum(), cl / cl.sum()
        hh = np.histogram(yb, bins=32, range=(0, 256))[0]; hl = np.histogram(ya, bins=32, range=(0, 256))[0]
        hh = hh / hh.sum(); hl = hl / hl.sum()
        seam = {
            'hub': a.hub,
            'ssim_luma_640': round(ssim(ya, yb), 4),
            'ssim_luma_1080_up': round(ssim(luma(last.astype(np.float32)), luma(hub_up.astype(np.float32))), 4),
            'trip32_hist_L1_half': round(float(np.abs(ph - pl).sum() / 2), 4),
            'trip32_bhattacharyya': round(float(-math.log(max(np.sqrt(ph * pl).sum(), 1e-9))), 4),
            'luma_hist_L1_half': round(float(np.abs(hh - hl).sum() / 2), 4),
            'mean_luma_last_vs_hub': [round(float(ya.mean()), 2), round(float(yb.mean()), 2)],
        }
        Image.fromarray(np.concatenate([np.asarray(Image.fromarray(last).resize((960, 540), Image.BOX)), np.asarray(hub.resize((960, 540), Image.NEAREST))], 1)).save(os.path.join(ROOT, f'out/intro1/seam_{a.tag}.png'))
    summary = {
        'tag': a.tag, 'frames': N, 'cuts_timeline': cuts, 'excused_frames': sorted(excused),
        '1_luma_delta': {'threshold': T_LUM, 'over': lum_all, 'unexcused': lum_bad, 'intended_monotone': sorted(monotone_ok), 'max_abs_unexcused': max([abs(rows[f]['dL']) for f in lum_bad], default=0)},
        '2_mad': {'pop_all': pop_all, 'pop_unexcused': pop_bad, 'static_frames': len(static), 'static_jitter': static_bad, 'hold_frames_identical': hold_same},
        '3_hf_oscillation': {'threshold': T_OSC, 'over': osc_all, 'unexcused': osc_bad, 'max': max(r['osc'] for r in rows)},
        '4_banding': {'frames_with_banded_tiles': band_bad, 'checked_until': post_q - 1},
        '5_camera': {'accel_jumps': acc_jumps, 'vel_jumps': vel_jumps, 'track_overshoot': overshoot, 'worst_accel_lr_diff': worst_acc, 'js_vs_py_max_pos_diff_m': cam_js},
        '6_deform': {'audit': audit, 'range_sweep': rng},
        '7_cuts': {'expected': expected, 'detected': detected, 'match': detected == expected},
        'purple_magenta_nobg': {k: {'mean': round(float(np.mean(v)), 4), 'max': round(float(np.max(v)), 4)} for k, v in pm_by_shot.items()},
        'final_frame': {'pm_nobg': rows[-1]['pm_nobg'], 'purple_nobg': rows[-1]['purple_nobg'], 'purple_hue': rows[-1]['purple_hue'], 'pal_exact': rows[-1]['pal_exact']},
        'seam': seam,
    }
    viol = len(lum_bad) + len(pop_bad) + len(static_bad) + len(osc_bad) + len(band_bad) + len(acc_jumps) + len(vel_jumps) + len(overshoot) \
        + (0 if summary['7_cuts']['match'] else 1) + (0 if hold_same in (True, None) else 1) \
        + ((audit['nan'] + len(audit['stretch_over_limit']) + len(audit['stray_vertex_frames'])) if audit else 0)
    summary['violations_total'] = viol
    with open(os.path.join(ROOT, f'out/intro1/metrics_{a.tag}.json'), 'w') as f:
        json.dump(summary, f, indent=1)
    keys = ['frame', 'shot', 'L', 'dL', 'mad', 'chi2', 'osc', 'band_worst', 'band_tiles', 'pm_nobg', 'purple_nobg', 'purple_hue', 'pal_exact']
    with open(os.path.join(ROOT, f'out/intro1/metrics_{a.tag}.csv'), 'w', newline='') as f:
        w = csv.DictWriter(f, fieldnames=keys); w.writeheader()
        for r in rows:
            w.writerow({k: r.get(k) for k in keys})
    print(json.dumps({k: v for k, v in summary.items() if k not in ('excused_frames',)}, indent=1, ensure_ascii=False)[:6000])


if __name__ == '__main__':
    main()
