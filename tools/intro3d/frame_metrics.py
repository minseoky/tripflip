"""INTRO1/INTRO2 자동 품질 지표(호스트 python3 + numpy + PIL). 매 렌더 후 실행.

usage: nice -n 19 python3 tools/intro3d/frame_metrics.py --frames out/intro2/frames --tag r1 [--outdir out/intro2]
          [--hub out/uiq4/after_hub_idle_1280x720.png] [--camera ...camera_path.json] [--audit ...deform_audit.json]
          [--rig out/intro2/rig_check.json] [--collision out/intro2/collision.json] [--silhouette out/intro2/silhouette.json]
출력: <outdir>/metrics_<tag>.csv(프레임별) · <outdir>/metrics_<tag>.json(요약·위반 목록)
지표: ① 휘도 Δ ② 프레임 차(MAD)·정지 구간 떨림·홀드 동일성 ③ 에지 고주파 진동(타일별 2차 차분) ④ 그라디언트 밴딩
      ⑤ 카메라 경로 속도·가속 연속성 ⑥ 변형 감사 ⑦ 컷 프레임 정합
      + 보라/마젠타 비율 · 팔레트 일치율 · 마지막 프레임↔게임 첫 장면
INTRO2(「칠라스 아트 풍」 lofi) 재정의 — 의도된 디더·그레인·정점 스냅 지터는 위반이 아니다:
  ②③ lofi>0 인 프레임(또는 그 이웃)은 Bayer 주기(내부 4 px = 출력 4k px)로 박스 평균한 휘도에서 잰다(디더·그레인 제거 → 남는 것은
     의도 외 불연속: 튐·깜빡임). ④ 같은 평균 영상에서. 정지 구간 상한은 그레인 잔여 이론값으로 T_STATIC_LOFI.
  ⑧ 잡음 예산: 고주파 잔차(원본 − 박스 평균)의 평평한 타일 표준편차 ≤ 1.5×예측 + 1.0. 예측 = √(Δ²/12 + (grain·255)²/12 + 스캔라인²),
     Δ = 255/(2^bits−1). lofi=0 프레임은 ≤ 0.8(8bit 해시 디더뿐 — 설명되지 않는 잡음 0).
  ⑨ 윤곽 흔들림(정점 스냅 지터): 내부 해상도 영상(최근접 확대의 칸 가운데 표본)에서 40×40 타일마다 프레임 쌍의 정수 이동량을 SAD 로 찾고,
     n−1→n→n+1 에서 방향이 뒤집히는(왕복) 타일의 이동량 ≥ 2 내부 px 이면 위반(브리프: 정지 프레임에서 윤곽이 2px 이상 흔들리지 않게).
  ⑩ 렌더 전 가드: 관절각(rig_check.json)·충돌(collision.json)·손 실루엣(silhouette.json) 위반 수를 합계에 더한다.
INTRO3E(전역 저해상도 재정의): `lofi.global.height`/`lofi.globalHeight` 트랙(INTRO2B·INTRO3C)이 켜진 프레임은 3D 장면을 무 AA 로 내부 격자에
  그린 정수배 확대라, 카메라·물체가 움직이면 윤곽이 내부 1 px 단위로 바뀌는 크롤이 의도(INTRO2B)다 → ③ 은 lofi 와 같이 참고로만 두고 ⑨(내부 격자 = 전역
  높이, lofi 단계보다 거친 쪽)로 판정한다. 전역 높이는 lofi.js globalHeightAt 와 같게 출력 높이의 약수로 올림(540p 의 216·360 → 270·540).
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

# 임계값(근거는 docs/INTRO3D.md §5·§12)
T_LUM = 2.0        # ① 평균 휘도 Δ(0..255)
T_MAD_POP = 2.5    # ② MAD 가 이웃 중앙값의 몇 배면 튐
T_MAD_MIN = 1.2    # ② 튐 판정 최소 MAD
T_STATIC = 0.05    # ② 정지 구간 MAD 상한
T_STATIC_LOFI = 0.25   # ② lofi 정지 구간: 그레인 잔여(박스 평균 뒤 σ≈0.1)의 MAD 기대 ≈0.11 → 여유 2배
T_OSC = 0.12       # ③ 타일 고주파 왕복 변화/평균
T_BAND = 0.5       # ④ 얕은 그라디언트에서 2레벨 이상 단차 비율 상한
T_ACC = 1e-6       # ⑤ 가속 좌우 극한 차
T_STRETCH = 60.0   # ⑥ 변 늘어남 비 상한
T_AXIS = 0.08      # ⑥ 정점–링 중심 거리 상한(m)
T_NOISE_K, T_NOISE_C, T_NOISE_CLEAN = 1.5, 1.0, 0.8   # ⑧
T_WOBBLE = 2       # ⑨ 왕복 이동량(내부 px) 이 이 값 이상이면 위반
LOFI_BOX = 12      # ②③④⑧ lofi 박스(출력 px) — 1080p·×3 에서 Bayer 4×4 주기. 4K(×6)면 24 로 자동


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
    """밴딩 = 얕은 그라디언트(평균 경사 < 0.6 레벨/px, 범위 ≥ 6)에서 0 아닌 이웃 차의 절반 넘게가 2레벨 이상 건너뜀."""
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


def lofi_at(tl, f, out_h):
    """scene/lofi.js lofiAt 의 파이썬 판(지표용 필드만)."""
    L = tl.get('lofi')
    r = {'lofi': 0.0, 'k': 1, 'ih': out_h, 'levels': 0, 'grain': 0.0, 'scan': 0.0}
    if not L or 'lofi.env' not in tl['tracks']:
        return r
    v = min(max(L['default'] * eval_track(tl['tracks']['lofi.env'], f), 0.0), 1.0)
    r['lofi'] = v
    if v <= 1e-4:
        return r
    st = next((s for s in L['steps'] if v >= s['min'] - 1e-9), None)
    if st and out_h % st['height'] == 0:
        r['ih'] = st['height']; r['k'] = out_h // st['height']
    b = next((s for s in L['bits'] if v >= s['min'] - 1e-9), None)
    if b:
        r['levels'] = (1 << b['bits']) - 1
    r['grain'] = L['grainMax'] * v
    r['scan'] = L['scanMax'] * v if r['k'] > 1 else 0.0
    return r


def global_k(tl, f, out_h):
    """INTRO3E: 전역 저해상도 배율(lofi.js globalHeightAt 의 파이썬 판). 0/끔이면 1."""
    L = tl.get('lofi') or {}
    tr = tl['tracks'].get('lofi.globalHeight')
    h = eval_track(tr, f) if tr else (L.get('global') or {}).get('height', 0)
    if not h or h >= out_h:
        return 1
    h = next(d for d in range(int(h), out_h + 1) if out_h % d == 0)
    return out_h // h


def noise_stats(y, lf, box):
    """⑧ 평평한 타일(박스 평균 경사 작음)에서 고주파 잔차 표준편차의 중앙값과 그 타일의 예측값."""
    lo = box_down(y, box)
    up = np.repeat(np.repeat(lo, box, 0), box, 1)
    h, w = up.shape
    res = y[:h, :w] - up
    ts = box * 5
    vals, preds = [], []
    gy, gx = np.abs(np.diff(lo, axis=0)), np.abs(np.diff(lo, axis=1))
    for ty in range(0, lo.shape[0] - 5, 5):
        for tx in range(0, lo.shape[1] - 5, 5):
            if gy[ty:ty + 4, tx:tx + 5].max() > 3 or gx[ty:ty + 5, tx:tx + 4].max() > 3:
                continue
            t = res[ty * box:ty * box + ts, tx * box:tx * box + ts]
            m = float(up[ty * box:ty * box + ts, tx * box:tx * box + ts].mean())
            if m < 6 or m > 245:      # 바닥(검정)·포화 근처는 양자화 오차가 잘려 예측이 안 맞는다
                continue
            vals.append(float(t.std()))
            dq = 255.0 / lf['levels'] if lf['levels'] else 0.0
            k = lf['k']
            scan_std = lf['scan'] * m * math.sqrt((1.0 / k) * (1 - 1.0 / k)) if k > 1 else 0.0
            preds.append(math.sqrt(dq * dq / 12 + (lf['grain'] * 255) ** 2 / 12 + scan_std ** 2))
    if not vals:
        return None, None, 0
    i = int(np.argsort(vals)[len(vals) // 2])
    return vals[i], preds[i], len(vals)


def internal_luma(y, k):
    """최근접 확대된 칸의 가운데 표본 = 내부 해상도 영상, 그 위에 4×4 이동 평균(Bayer 주기)을 걸어 화면 고정 디더·그레인을 지운다
    (디더는 화면에 붙어 있어 그대로 두면 '이동 0' 이 잘못 맞는다 — r1 검토에서 확인). 이동 평균이라 1 px 이동 정밀도는 그대로."""
    o = k // 2
    z = y[o::k, o::k]
    c = np.pad(z, ((1, 0), (1, 0))).cumsum(0).cumsum(1)
    return (c[4:, 4:] - c[:-4, 4:] - c[4:, :-4] + c[:-4, :-4]) / 16.0


def tile_shifts(a, b, ts=40, rng=3):
    """a→b 정수 이동량(타일별, 질감 있는 타일만). 반환 dict[(ty,tx)] = (dy,dx)."""
    H, W = a.shape
    out = {}
    pad = rng
    for ty in range(pad, H - ts - pad, ts):
        for tx in range(pad, W - ts - pad, ts):
            A = a[ty:ty + ts, tx:tx + ts]
            if A.std() < 6:
                continue
            sads = {}
            for dy in range(-rng, rng + 1):
                for dx in range(-rng, rng + 1):
                    B = b[ty + dy:ty + dy + ts, tx + dx:tx + dx + ts]
                    sads[(dy, dx)] = float(np.abs(A - B).mean())
            bd = min(sads, key=lambda k: (sads[k], abs(k[0]) + abs(k[1])))
            best = sads[bd]
            # 유일성: 최적에서 2칸 넘게 떨어진 이동 중 가장 좋은 것보다 분명히 나아야(블라인드 날개 같은 주기 무늬는 이동을 확정할 수 없어 뺀다)
            far = [v for k, v in sads.items() if max(abs(k[0] - bd[0]), abs(k[1] - bd[1])) >= 2]
            if far and best > 0.7 * min(far):
                continue
            z = sads[(0, 0)]
            out[(ty, tx)] = bd if best < 0.85 * z else (0, 0)
    return out


def clue_legibility(frames_dir, roi_path, n_frames, min_px=3.0, min_run=30):
    """INTRO3B ⑪ 단서 가독(콘티 §4.4 (a)): 프레임을 640×360 으로 박스 축소한 뒤 clue_roi.mjs 의 투영 다각형(1 px 팽창) 안에서
    봉투 붉은 띠 = 붉은 픽셀(색상 ≤25°·≥340°, 채도 ≥0.35, 명도 ≥0.2) 수 / 긴 변 길이, 액자 받침 = 둘레 고리(3–7 px) 중앙값과 휘도 차 ≥12 인 픽셀 수 / 긴 변
    → 실효 두께(px). 통과 = 두께 ≥ min_px 가 min_run 프레임(1 s) 이상 연속(띠: C1∪C2, 받침: C1). 실루엣을 기하가 아니라 실제 렌더 픽셀로 잰다."""
    from PIL import ImageDraw, ImageFilter
    roi = json.load(open(roi_path))
    res = {'band': {}, 'strut': {}}
    for n in range(n_frames):
        r = roi['frames'].get(str(n))
        fp = os.path.join(frames_dir, f'f_{n:04d}.png')
        if not r or not os.path.exists(fp):
            continue
        im = Image.open(fp).convert('RGB').resize((640, 360), Image.BOX)
        a = np.asarray(im).astype(np.float32) / 255
        for key in ('band', 'strut'):
            q = r.get(key)
            if not q or not q['in_view']:
                continue
            m = Image.new('L', (640, 360), 0)
            ImageDraw.Draw(m).polygon([tuple(p) for p in q['poly']], fill=255)
            m = np.asarray(m.filter(ImageFilter.MaxFilter(3))) > 0
            if m.sum() == 0:
                continue
            if key == 'band':
                mx, mn = a.max(2), a.min(2)
                sat = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-6), 0)
                rr, gg, bb = a[..., 0], a[..., 1], a[..., 2]
                dl = np.maximum(mx - mn, 1e-6)
                hue = np.where(mx == rr, ((gg - bb) / dl) % 6, np.where(mx == gg, (bb - rr) / dl + 2, (rr - gg) / dl + 4)) * 60
                hit = m & ((hue <= 25) | (hue >= 340)) & (sat >= 0.35) & (mx >= 0.2)
            else:
                y = luma(a * 255)
                big = Image.fromarray((m * 255).astype(np.uint8))
                ring = (np.asarray(big.filter(ImageFilter.MaxFilter(15))) > 0) & ~(np.asarray(big.filter(ImageFilter.MaxFilter(7))) > 0)
                if ring.sum() == 0:
                    continue
                hit = m & (np.abs(y - float(np.median(y[ring]))) >= 12)
            res[key][n] = round(float(hit.sum()) / max(q['long_px'], 1.0), 2)
    out = {}
    for key, fr in res.items():
        best, cur, start, bs = 0, 0, None, None
        for n in sorted(fr):
            if fr[n] >= min_px and (cur and n == prev + 1 or not cur):
                if not cur:
                    start = n
                cur += 1
            elif fr[n] >= min_px:
                cur, start = 1, n
            else:
                cur = 0
            prev = n
            if cur > best:
                best, bs = cur, start
        out[key] = {'frames_measured': len(fr), 'max_px': max(fr.values(), default=0), 'frames_ge_min': sum(1 for v in fr.values() if v >= min_px),
                    'longest_run': best, 'run_start': bs, 'pass': best >= min_run, 'series': fr}
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--frames', default='out/intro2/frames')
    ap.add_argument('--tag', default='latest')
    ap.add_argument('--outdir', default='out/intro2')
    ap.add_argument('--hub', default='out/uiq4/after_hub_idle_1280x720.png')
    ap.add_argument('--camera', default='out/intro2/camera_path.json')
    ap.add_argument('--audit', default='out/intro2/deform_audit.json')
    ap.add_argument('--range', default='out/intro2/deform_range.json')
    ap.add_argument('--rig', default='out/intro2/rig_check.json')
    ap.add_argument('--collision', default='out/intro2/collision.json')
    ap.add_argument('--silhouette', default='out/intro2/silhouette.json')
    ap.add_argument('--timeline', default='assets/intro3d/timeline.json')
    ap.add_argument('--clues', default=None, help='INTRO3B ⑪ 단서 가독: clue_roi.mjs 출력 JSON')
    ap.add_argument('--clues-only', action='store_true', help='⑪ 만 계산해 출력(다른 지표 생략)')
    a = ap.parse_args()
    if a.clues_only:
        tl0 = json.load(open(os.path.join(ROOT, a.timeline)))
        cl = clue_legibility(os.path.join(ROOT, a.frames), os.path.join(ROOT, a.clues), tl0['meta']['frames'])
        os.makedirs(os.path.join(ROOT, a.outdir), exist_ok=True)
        json.dump(cl, open(os.path.join(ROOT, a.outdir, f'clues_{a.tag}.json'), 'w'))
        print(json.dumps({k: {kk: vv for kk, vv in v.items() if kk != 'series'} for k, v in cl.items()}))
        return
    od = os.path.join(ROOT, a.outdir)
    tl = json.load(open(os.path.join(ROOT, a.timeline)))
    N = tl['meta']['frames']
    cuts = cut_frames(tl)
    flick = set()
    for ev in tl['flicker']:
        for f in ev['frames']:
            flick.add(f)
        flick.add(max(ev['frames']) + 1)
        flick.add(max(ev['frames']) + 2)
    steps = {s['frame'] for s in tl['intendedSteps']}
    for st_ in tl['intendedSteps']:
        steps |= set(st_.get('frames', []))   # INTRO3B: 여러 프레임 단계(깜빡임 3·3·3)
    excused = set(cuts) | flick | steps
    post_q = min([s['frame'] for s in tl['intendedSteps'] if s['name'].startswith('pixel_step')] or [N])  # 이후는 의도된 포스터화(INTRO3B: 깜빡임 단계는 포스터화가 아님)

    def shot_of(n):
        for s in tl['shots']:
            if s['start'] <= n <= s['end']:
                return s['id']

    rows, prev, prev_hist = [], None, None
    hf_c, hf_l, yd_c, yd_l = [], [], [], []
    pm_by_shot = {}
    lfs, internals = [], {}
    noise_rows = []
    out_h = None
    for n in range(N):
        fp = os.path.join(ROOT, a.frames, f'f_{n:04d}.png')
        im = np.asarray(Image.open(fp).convert('RGB'))
        out_h = im.shape[0]
        box = LOFI_BOX * out_h // 1080
        lf = lofi_at(tl, n, out_h)
        lf['gk'] = global_k(tl, n, out_h)
        lfs.append(lf)
        y = luma(im.astype(np.float32))
        yd_c.append(box_down(y, 4)); yd_l.append(box_down(y, box))
        hf_c.append(tile_hf(box_down(y, 2))); hf_l.append(tile_hf(box_down(y, box)))   # Bayer 한 주기(내부 4 px) 박스 — 디더·그레인을 지운 뒤 고주파
        if max(lf['k'], lf['gk']) > 1:
            internals[n] = internal_luma(y, max(lf['k'], lf['gk']))   # INTRO3E: 전역 격자가 더 거칠면 그쪽
        hist = np.histogram(y, bins=32, range=(0, 256))[0].astype(np.float64)
        hist /= hist.sum()
        L = float(y.mean())
        r = {'frame': n, 'shot': shot_of(n), 'L': round(L, 3), 'lofi': round(lf['lofi'], 4), 'k': lf['k']}
        if prev is not None:
            lofi_pair = lf['lofi'] > 0 or lfs[n - 1]['lofi'] > 0
            A, B = (yd_l if lofi_pair else yd_c)[n], (yd_l if lofi_pair else yd_c)[n - 1]
            r['dL'] = round(L - prev['L'], 3)
            r['mad'] = round(float(np.abs(A - B).mean()), 4)
            r['mad_raw'] = round(float(np.abs(yd_c[n] - yd_c[n - 1]).mean()), 4)
            r['chi2'] = round(float(((hist - prev_hist) ** 2 / (hist + prev_hist + 1e-9)).sum() / 2), 4)
        else:
            r['dL'], r['mad'], r['mad_raw'], r['chi2'] = 0.0, 0.0, 0.0, 0.0
        if n < post_q:
            g = im[..., 1].astype(np.float32)
            bw, bc = banding(np.round(box_down(g, box)).astype(np.uint8), ts=30) if lf['lofi'] > 0 else banding(im[..., 1])
        else:
            bw, bc = 0.0, 0
        r['band_worst'], r['band_tiles'] = round(bw, 3), bc
        # ⑧ 잡음 예산
        ns, npred, nt = noise_stats(y, lf, box)
        r['noise'] = None if ns is None else round(ns, 3)
        r['noise_pred'] = None if npred is None else round(npred, 3)
        if ns is not None:
            lim = (T_NOISE_K * npred + T_NOISE_C) if lf['lofi'] > 0 else T_NOISE_CLEAN
            r['noise_ok'] = ns <= lim
            noise_rows.append((n, ns, npred, lim, nt))
        else:
            r['noise_ok'] = True
        cnt, exact = classify(im)
        tot = cnt.sum(); bg = sum(cnt[i] for i in BG)
        pm = sum(cnt[i] for i in PURPLE | MAGENTA)
        r['pm_nobg'] = round(float(pm / max(tot - bg, 1)), 4)
        r['purple_nobg'] = round(float(sum(cnt[i] for i in PURPLE) / max(tot - bg, 1)), 4)
        r['pal_exact'] = round(exact, 4)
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
        prev, prev_hist = {'L': L}, hist
        if n == N - 2:
            last2 = im.copy()
        if n == N - 1:
            last = im.copy()
    hf_c, hf_l = np.array(hf_c), np.array(hf_l)
    for n in range(N):
        if 0 < n < N - 1:
            use_l = any(lfs[k]['lofi'] > 0 for k in (n - 1, n, n + 1))
            hfs = hf_l if use_l else hf_c
            d0, d1 = hfs[n] - hfs[n - 1], hfs[n + 1] - hfs[n]
            flip = (d0 * d1) < 0
            amp = np.where(flip, np.minimum(np.abs(d0), np.abs(d1)), 0.0) / (hfs[n - 1:n + 2].mean(0) + 1.0)
            rows[n]['osc'] = round(float(amp.max()), 4)
        else:
            rows[n]['osc'] = 0.0
    # ⑨ 윤곽 흔들림(내부 해상도, 같은 k 가 이어지는 구간)
    shifts = {}
    for n in range(1, N):
        if n in internals and (n - 1) in internals and internals[n].shape == internals[n - 1].shape and n not in cuts and n not in flick and (n - 1) not in flick:
            shifts[n] = tile_shifts(internals[n - 1], internals[n])
    wob_bad, wob_rev1, wob_tiles = [], 0, 0
    for n in range(1, N - 1):
        if n in shifts and (n + 1) in shifts:
            amp_max = 0
            for key, d0 in shifts[n].items():
                d1 = shifts[n + 1].get(key)
                if d1 is None:
                    continue
                wob_tiles += 1
                if d0[0] * d1[0] + d0[1] * d1[1] < 0:
                    amp = min(max(abs(d0[0]), abs(d0[1])), max(abs(d1[0]), abs(d1[1])))
                    amp_max = max(amp_max, amp)
                    if amp == 1:
                        wob_rev1 += 1
            rows[n]['wobble'] = amp_max
            if amp_max >= T_WOBBLE:
                wob_bad.append(n)
        else:
            rows[n].setdefault('wobble', None)
    rows[0].setdefault('wobble', None); rows[-1].setdefault('wobble', None)

    # ① 휘도
    lum_all = [r['frame'] for r in rows if abs(r['dL']) > T_LUM]
    monotone_ok = set()
    for ch in tl.get('intendedChanges', []):
        a0, a1 = ch['frames']
        ds = [rows[f]['dL'] for f in range(a0, a1 + 1) if f not in excused]
        if all(d <= 0.05 for d in ds) or all(d >= -0.05 for d in ds):
            monotone_ok |= set(range(a0, a1 + 1))
        elif ch.get('maxAbsDL') is not None and all(abs(d) <= ch['maxAbsDL'] for d in ds):
            monotone_ok |= set(range(a0, a1 + 1))   # INTRO3B: 빠른 카메라 팬 — 단조는 아니지만 프레임당 휘도 변화가 상한 안
    lum_bad = [f for f in lum_all if f not in excused and f not in monotone_ok]
    # ② MAD 튐 + 정지 구간
    mads = np.array([r['mad'] for r in rows])
    pop_all, pop_bad = [], []
    for n in range(1, N):
        w = np.concatenate([mads[max(1, n - 4):n], mads[n + 1:n + 5]])
        med = float(np.median(w)) if w.size else 0
        if mads[n] > T_MAD_MIN and mads[n] > T_MAD_POP * max(med, 0.2):
            pop_all.append(n)
            # INTRO3E: 의도된 단조 변화 구간에서 화면 전체가 같이 밝아지는 것(MAD ≈ |ΔL|, 예: 이음 노출 램프)은 튐이 아니다
            uniform = n in monotone_ok and mads[n] <= 1.1 * abs(rows[n]['dL']) + 0.1
            if n not in excused and not uniform:
                pop_bad.append(n)
    names = list(tl['tracks'].keys())
    static = []
    for n in range(1, N):
        same = all(eval_track(tl['tracks'][k], n) == eval_track(tl['tracks'][k], n - 1) for k in names)
        shake = eval_track(tl['tracks']['cam.shake'], n) != 0 or eval_track(tl['tracks']['hand.tremor'], n) != 0 and eval_track(tl['tracks']['hand.visible'], n) > 0.5
        if same and not shake and n not in flick and n not in steps and n not in cuts:
            static.append(n)
    static_bad = [n for n in static if mads[n] > (T_STATIC_LOFI if lfs[n]['lofi'] > 0 else T_STATIC)]
    hold = tl['holdFrames']
    hold_same = bool(np.array_equal(last2, last)) if hold == [N - 2, N - 1] else None
    # ③ 고주파 진동
    near = set()
    for e in excused:
        near |= {e - 1, e, e + 1}
    osc_all = [r['frame'] for r in rows if r['osc'] > T_OSC]
    # lofi 구간(이웃 포함)은 정점 스냅의 1 px 계단 이동이 의도라 ③ 대신 ⑨(윤곽 왕복 px)로 판정 — ③ 값은 참고로만 남긴다
    lofi_near = {f for f in range(N) if any(0 <= k < N and (lfs[k]['lofi'] > 0 or lfs[k]['gk'] > 1) for k in (f - 1, f, f + 1))}   # INTRO3E: 전역 저해상도 프레임도
    osc_lofi_info = [f for f in osc_all if f in lofi_near and f not in near]
    osc_bad = [f for f in osc_all if f not in near and f not in lofi_near]
    # ④ 밴딩
    band_bad = [r['frame'] for r in rows if r['band_tiles'] > 0]
    # ⑧ 잡음 예산
    # INTRO3E: trip32 양자화 + Bayer 디더(post.palMix·post.dither > 0)가 켜진 프레임의 잔차는 의도된 팔레트 디더(예측식에 없음) — 팔레트 일치율이 대신 판정
    def pal_dither(f):
        t = tl['tracks']
        return 'post.dither' in t and 'post.palMix' in t and eval_track(t['post.dither'], f) > 0 and eval_track(t['post.palMix'], f) > 0
    noise_dither_info = [r['frame'] for r in rows if not r['noise_ok'] and pal_dither(r['frame'])]
    noise_bad = [r['frame'] for r in rows if not r['noise_ok'] and not pal_dither(r['frame'])]
    # ⑤ 카메라 연속성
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
            g = h / 10
            q0, qm1, qm2, qp1, qp2 = cam_vec(f), cam_vec(f - g), cam_vec(f - 2 * g), cam_vec(f + g), cam_vec(f + 2 * g)
            dj2 = float(np.abs((qp2 - 2 * qp1 + q0) / g ** 2 - (q0 - 2 * qm1 + qm2) / g ** 2).max())
            if dj2 > 0.5 * dj:
                acc_jumps.append((f, dj, dj2))
            dj = dj2
        worst_acc = max(worst_acc, dj)
        if float(np.abs(vr - vl).max()) > 1e-5:
            vel_jumps.append(f)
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
    detected = [r['frame'] for r in rows if r['mad_raw'] > 12 and r['chi2'] > 0.05 and r['frame'] not in (flick | steps)]
    expected = [s['start'] for s in tl['shots'] if s['cutIn'] and s['start'] > 0 and not s.get('jump')]   # INTRO3B: 점프컷(같은 구도, 손만 바뀜)은 영상 차로 검출되지 않는 게 정상
    # ⑩ 렌더 전 가드
    def load(p):
        fp = os.path.join(ROOT, p)
        return json.load(open(fp)) if os.path.exists(fp) else None
    rig, col, sil = load(a.rig), load(a.collision), load(a.silhouette)
    guards = {
        'joint_violations': None if rig is None else rig['violations'],
        'joint_violation_frames': None if rig is None else rig['violation_frames'],
        'joint_summary': None if rig is None else rig['summary'],
        'collision_violations': None if col is None else col['violations'],
        'collision_violation_frames': None if col is None else col['violation_frames'],
        'chopsticks_max_mm': None if col is None else {k: v['mm'] for k, v in col.get('chopsticks', {}).items() if k.startswith('chopstick')},
        'silhouette_checked': None if sil is None else sil['checked'],
        'silhouette_failed': None if sil is None else sil['failed'],
    }
    # 이음 평가
    seam = None
    hubp = os.path.join(ROOT, a.hub)
    if os.path.exists(hubp):
        hub = Image.open(hubp).convert('RGB').resize((640, 360), Image.NEAREST)
        lst = Image.fromarray(last).resize((640, 360), Image.BOX)
        hub_up = np.asarray(hub.resize((last.shape[1], last.shape[0]), Image.NEAREST))
        ya, yb = luma(np.asarray(lst).astype(np.float32)), luma(np.asarray(hub).astype(np.float32))
        ch, _ = classify(np.asarray(hub), 1)
        cl, _ = classify(np.asarray(lst), 1)
        ph, pl = ch / ch.sum(), cl / cl.sum()
        hh = np.histogram(yb, bins=32, range=(0, 256))[0]; hl = np.histogram(ya, bins=32, range=(0, 256))[0]
        hh = hh / hh.sum(); hl = hl / hl.sum()
        seam = {
            'hub': a.hub,
            'ssim_luma_640': round(ssim(ya, yb), 4),
            'ssim_luma_full_up': round(ssim(luma(last.astype(np.float32)), luma(hub_up.astype(np.float32))), 4),
            'trip32_hist_L1_half': round(float(np.abs(ph - pl).sum() / 2), 4),
            'luma_hist_L1_half': round(float(np.abs(hh - hl).sum() / 2), 4),
            'mean_luma_last_vs_hub': [round(float(ya.mean()), 2), round(float(yb.mean()), 2)],
        }
    lofi_frames = [r['frame'] for r in rows if r['lofi'] > 0]
    nz = [x for x in noise_rows if lfs[x[0]]['lofi'] > 0]
    summary = {
        'tag': a.tag, 'frames': N, 'cuts_timeline': cuts, 'excused_frames': sorted(excused),
        'lofi': {'frames': [min(lofi_frames), max(lofi_frames)] if lofi_frames else None, 'default': tl.get('lofi', {}).get('default'),
                 'step_frames': sorted(s['frame'] for s in tl['intendedSteps'] if s['name'].startswith('lofi_')),
                 'grain_frame_mean_std_levels_theory': round(float(tl['lofi']['grainMax'] * tl['lofi']['default'] * 255 / math.sqrt(12) / math.sqrt(640 * 360)), 4) if tl.get('lofi') else None},
        '1_luma_delta': {'threshold': T_LUM, 'over': lum_all, 'unexcused': lum_bad, 'intended_monotone': sorted(monotone_ok), 'max_abs_unexcused': max([abs(rows[f]['dL']) for f in lum_bad], default=0)},
        '2_mad': {'pop_all': pop_all, 'pop_unexcused': pop_bad, 'static_frames': len(static), 'static_jitter': static_bad, 'hold_frames_identical': hold_same, 'lofi_box_px': LOFI_BOX * out_h // 1080},
        '3_hf_oscillation': {'threshold': T_OSC, 'over': osc_all, 'unexcused': osc_bad, 'lofi_informational_judged_by_9': osc_lofi_info, 'max': max(r['osc'] for r in rows)},
        '4_banding': {'frames_with_banded_tiles': band_bad, 'checked_until': post_q - 1},
        '5_camera': {'accel_jumps': acc_jumps, 'vel_jumps': vel_jumps, 'track_overshoot': overshoot, 'worst_accel_lr_diff': worst_acc, 'js_vs_py_max_pos_diff_m': cam_js},
        '6_deform': {'audit': audit, 'range_sweep_rows': None if rng is None else len(rng), 'range_sweep_nan': None if rng is None else sum(x['nan'] for x in rng), 'range_sweep_max_stretch': None if rng is None else max(x['maxRatio'] for x in rng)},
        '7_cuts': {'expected': expected, 'detected': detected, 'match': detected == expected},
        '8_noise_budget': {'violations': noise_bad, 'palette_dither_informational': noise_dither_info, 'lofi_noise_measured_median': round(float(np.median([x[1] for x in nz])), 3) if nz else None,
                           'lofi_noise_pred_median': round(float(np.median([x[2] for x in nz])), 3) if nz else None,
                           'clean_noise_max': round(max([x[1] for x in noise_rows if lfs[x[0]]['lofi'] == 0], default=0), 3)},
        '9_wobble': {'threshold_internal_px': T_WOBBLE, 'violations': wob_bad, 'tiles_compared': wob_tiles, 'reversals_1px': wob_rev1,
                     'max': max([r['wobble'] for r in rows if r.get('wobble') is not None], default=0)},
        '10_guards': guards,
        'purple_magenta_nobg': {k: {'mean': round(float(np.mean(v)), 4), 'max': round(float(np.max(v)), 4)} for k, v in pm_by_shot.items()},
        'final_frame': {'pm_nobg': rows[-1]['pm_nobg'], 'purple_nobg': rows[-1]['purple_nobg'], 'purple_hue': rows[-1]['purple_hue'], 'pal_exact': rows[-1]['pal_exact']},
        'seam': seam,
        '11_clue_legibility': None if not a.clues else {k: {kk: vv for kk, vv in v.items() if kk != 'series'} for k, v in clue_legibility(os.path.join(ROOT, a.frames), os.path.join(ROOT, a.clues), N).items()},
    }
    g = guards
    viol = len(lum_bad) + len(pop_bad) + len(static_bad) + len(osc_bad) + len(band_bad) + len(acc_jumps) + len(vel_jumps) + len(overshoot) \
        + (0 if summary['7_cuts']['match'] else 1) + (0 if hold_same in (True, None) else 1) \
        + ((audit['nan'] + len(audit['stretch_over_limit']) + len(audit['stray_vertex_frames'])) if audit else 0) \
        + len(noise_bad) + len(wob_bad) + (g['joint_violations'] or 0) + (g['collision_violations'] or 0) + (g['silhouette_failed'] or 0)
    summary['violations_total'] = viol
    with open(os.path.join(od, f'metrics_{a.tag}.json'), 'w') as f:
        json.dump(summary, f, indent=1)
    keys = ['frame', 'shot', 'lofi', 'k', 'L', 'dL', 'mad', 'mad_raw', 'chi2', 'osc', 'wobble', 'noise', 'noise_pred', 'band_worst', 'band_tiles', 'pm_nobg', 'purple_nobg', 'purple_hue', 'pal_exact']
    with open(os.path.join(od, f'metrics_{a.tag}.csv'), 'w', newline='') as f:
        w = csv.DictWriter(f, fieldnames=keys); w.writeheader()
        for r in rows:
            w.writerow({k: r.get(k) for k in keys})
    print(json.dumps({k: v for k, v in summary.items() if k not in ('excused_frames',)}, indent=1, ensure_ascii=False)[:7000])


if __name__ == '__main__':
    main()
