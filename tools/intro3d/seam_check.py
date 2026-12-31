"""INTRO3C 이음 검사(콘티 §3 C8 ⑥) — 영상 마지막 프레임 ↔ 게임의 첫 2D 장면(인트로 카드 intro.scenes[1], bg_act1 + T4).

기준(콘티 ⑥ + 브리프): 마지막 프레임 평균 휘도 목표 50(허브 63 이 아니라 2D 카드 ≈44 기준), |휘도 차| ≤ 8,
trip32 팔레트 일치 100 %(마지막 프레임의 모든 픽셀이 trip32 32색 중 하나), trip32 히스토그램 L1/2 ≤ 0.5.
보라 비율: trip32 보라+마젠타(바탕 PAL 0–2 제외) ≤ 8 %, 지각 보라(색상 255–330°, 채도 > 0.25, 바탕 제외) ≤ 10 % —
둘 다 글림 스프라이트 픽셀(캐릭터 몫, CHAR1 §1.4)을 뺀 값을 판정에 쓴다(뺀 전 값도 기록).

글림 픽셀 = 프레임에서 species_glim.png(정면) 또는 GLIM_BACK(뒷모습) ×2 와 **바이트 동일**한 자리(전수 탐색)를 찾아 그 불투명 텍셀 영역.
찾은 일치율 자체가 캐릭터 일관성 검사(CHAR1 §6 #3·#4)다.

입력 크기: 1920×1080(3×3 칸 가운데 픽셀) · 960×540 · 1280×720(최근접) · 640×360 그대로.
usage:
  python3 tools/intro3d/seam_check.py --last out/intro3/last_frame_640x360.png --card out/uiq0/cutscene_intro_1_1280x720.png --bg out/char1/bg_act1_composite.png --out out/intro3/seam
  (판정 기준 = --bg 카드 배경. --card 는 글 상자까지 포함한 카드 화면 — 참고 수치·비교 그림)
  python3 tools/intro3d/seam_check.py --frames out/intro3/c/frames --range 1110-1499 --json out/intro3/c/purple.json   # 컷 구간 보라·팔레트·휘도 표
"""
import argparse, glob, json, os, re, sys
import numpy as np
from PIL import Image, ImageDraw

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
TRIP32 = ['#05030f', '#120a2a', '#1d1446', '#2a1f6b', '#3b2d8f', '#4a1a5c', '#2b0f3a', '#7a1f6e', '#c92c9a', '#ff4fd8', '#ffa6ec', '#0f5a7a', '#1aa0c8', '#34f0ff', '#9af6ff', '#2a6a1f', '#5fbf1e', '#a4f52a', '#d9ff85', '#7a4fe0', '#a673ff', '#cfb5ff', '#8a2a1a', '#e0501e', '#ff8a3a', '#ffc48a', '#d9a01a', '#ffe03a', '#fff7b0', '#5a5478', '#9a93b8', '#f2eefa']
PAL = np.array([[int(h[i:i + 2], 16) for i in (1, 3, 5)] for h in TRIP32], np.int32)
BG, PURPLE, MAGENTA = {0, 1, 2}, {3, 4, 6, 19, 20, 21}, {5, 7, 8, 9, 10}
T = {'luma_target': 50.0, 'luma_diff_max': 8.0, 'hist_l1_half_max': 0.5, 'pal_exact': 1.0, 'pm_nobg_max': 0.08, 'hue_purple_max': 0.10}


def load640(p):
    im = Image.open(p).convert('RGB')
    a = np.asarray(im)
    h, w = a.shape[:2]
    if (w, h) == (640, 360):
        return a.copy()
    if w % 640 == 0 and h % 360 == 0 and w // 640 == h // 360 and w // 640 % 2 == 1:
        k = w // 640
        return a[k // 2::k, k // 2::k].copy()   # 홀수 배율: 칸 가운데 픽셀(정수배 확대의 원래 값)
    return np.asarray(im.resize((640, 360), Image.NEAREST)).copy()


def luma(a):
    a = a.astype(np.float32)
    return a[..., 0] * 0.2126 + a[..., 1] * 0.7152 + a[..., 2] * 0.0722


def classify(a):
    s = a.reshape(-1, 3).astype(np.int32)
    d = ((s[:, None, :] - PAL[None, :, :]) ** 2).sum(-1)
    return d.argmin(1).reshape(a.shape[:2]), (d.min(1) == 0).reshape(a.shape[:2])


def hue_sat(a):
    f = a.astype(np.float32) / 255
    mx, mn = f.max(-1), f.min(-1)
    c = mx - mn
    r, g, b = f[..., 0], f[..., 1], f[..., 2]
    h = np.zeros_like(mx)
    m = c > 1e-6
    rr = m & (mx == r); gg = m & (mx == g) & ~rr; bb = m & ~rr & ~gg
    h[rr] = (60 * ((g - b)[rr] / c[rr])) % 360
    h[gg] = 60 * ((b - r)[gg] / c[gg]) + 120
    h[bb] = 60 * ((r - g)[bb] / c[bb]) + 240
    s = np.where(mx > 1e-6, c / np.maximum(mx, 1e-6), 0)
    return h, s, mx


# ---- 글림 스프라이트(정면 PNG · 뒷모습 생성 문자열) ×2 ----
def _sprites():
    out = {}
    fr = np.asarray(Image.open(os.path.join(ROOT, 'assets/species/species_glim.png')).convert('RGBA'))
    out['front'] = fr
    js = open(os.path.join(ROOT, 'assets/intro3d/scene/glim_sprites.js')).read()
    pal = json.loads(re.search(r'GLIM_PAL = (\{.*?\});', js).group(1))
    rows = re.findall(r"'([^']{64})'", js[js.index('export const GLIM_BACK'):js.index('export const GLIM_ORDER =')])
    bk = np.zeros((64, 64, 4), np.uint8)
    for y, r in enumerate(rows):
        for x, ch in enumerate(r):
            if ch != '.':
                h = pal[ch]
                bk[y, x] = [int(h[1:3], 16), int(h[3:5], 16), int(h[5:7], 16), 255]
    out['back'] = bk
    return out


SPR = None


SIL = np.array([5, 3, 15], np.uint8)   # 채움 전 실루엣 색(PAL[0], arrival.js GLIM_SPRITE.silColor)


def find_glim(a, scale=2):
    """프레임에서 스프라이트 ×scale 자리 찾기 → (이름, x0, y0, 일치율, 마스크, 색 텍셀 비율). 없으면 None.
    일치 = 불투명 텍셀마다 원본 색 또는 실루엣 색(채움 중)과 바이트 동일. 완성 프레임이면 색 비율 1.0 = species_glim.png ×2 와 동일."""
    global SPR
    if SPR is None:
        SPR = _sprites()
    best = None
    H, W = a.shape[:2]
    for name, sp in SPR.items():
        big = np.repeat(np.repeat(sp, scale, 0), scale, 1)
        op = big[..., 3] > 0
        ys, xs = np.nonzero(op)
        idx = np.linspace(0, len(ys) - 1, 40).astype(int)   # 표본 텍셀 40개로 후보 자리 거르기 → 전수 확인
        ok = np.ones((H - big.shape[0] + 1, W - big.shape[1] + 1), bool)
        for y, x in zip(ys[idx], xs[idx]):
            w = a[y:y + ok.shape[0], x:x + ok.shape[1]]
            ok &= (w == big[y, x, :3]).all(-1) | (w == SIL).all(-1)
            if not ok.any():
                break
        for y0, x0 in zip(*np.nonzero(ok)):
            win = a[y0:y0 + big.shape[0], x0:x0 + big.shape[1]]
            col = (win == big[..., :3]).all(-1) & op
            m = col | ((win == SIL).all(-1) & op)
            ratio = m.sum() / op.sum()
            key = (ratio, col.sum())
            if best is None or key > (best[3], best[5] * op.sum()):
                mask = np.zeros((H, W), bool)
                mask[y0:y0 + big.shape[0], x0:x0 + big.shape[1]] = op
                best = (name, int(x0), int(y0), float(ratio), mask, float(col.sum() / op.sum()))
    return best


def stats(a, glim=True):
    idx, exact = classify(a)
    nb = ~np.isin(idx, list(BG))
    pm = np.isin(idx, list(PURPLE | MAGENTA))
    h, s, v = hue_sat(a)
    hp = (h >= 255) & (h <= 330) & (s > 0.25) & (v > 0.06)
    g = find_glim(a) if glim else None
    gm = g[4] if g else np.zeros(a.shape[:2], bool)
    nbg = nb & ~gm
    cnt = np.bincount(idx.ravel(), minlength=32)
    top = sorted(((TRIP32[i], 100 * cnt[i] / idx.size) for i in range(32)), key=lambda x: -x[1])
    return {
        'luma': float(luma(a).mean()), 'pal_exact': float(exact.mean()),
        'pm_nobg': float((pm & nb).sum() / max(nb.sum(), 1)),
        'pm_nobg_noglim': float((pm & nbg).sum() / max(nbg.sum(), 1)),
        'hue_purple': float((hp & nbg).sum() / max(nbg.sum(), 1)),
        'hue_purple_withglim': float((hp & nb).sum() / max(nb.sum(), 1)),
        'glim': None if not g else {'view': g[0], 'x0': g[1], 'y0': g[2], 'match': round(g[3], 5), 'colored': round(g[5], 4), 'px': int(gm.sum())},
        'hist': (cnt / cnt.sum()).tolist(), 'top': top,
    }


def seam(last_p, card_p, out, bg_p=None):
    """판정 기준 = 카드 배경(bg_p, 콘티 ⑥ 의 '2D 카드 ≈44' = bg_act1). 카드 화면 전체(글 상자 포함, card_p)는 참고 수치로 같이 기록."""
    os.makedirs(out, exist_ok=True)
    la, ca = load640(last_p), load640(card_p)
    sl, sc = stats(la), stats(ca, glim=False)
    l1_screen = float(np.abs(np.array(sl['hist']) - np.array(sc['hist'])).sum() / 2)
    ref = stats(load640(bg_p), glim=False) if bg_p else sc
    l1 = float(np.abs(np.array(sl['hist']) - np.array(ref['hist'])).sum() / 2)
    res = {
        'last': last_p, 'card': card_p,
        'reference': bg_p or card_p, 'luma_last': round(sl['luma'], 2), 'luma_ref': round(ref['luma'], 2), 'luma_diff': round(sl['luma'] - ref['luma'], 2),
        'card_screen': {'luma': round(sc['luma'], 2), 'luma_diff': round(sl['luma'] - sc['luma'], 2), 'trip32_hist_L1_half': round(l1_screen, 4), 'pal_exact': round(sc['pal_exact'], 5)},
        'pal_exact_ref': round(ref['pal_exact'], 5),
        'luma_target': T['luma_target'], 'pal_exact_last': round(sl['pal_exact'], 5), 'pal_exact_card': round(sc['pal_exact'], 5),
        'trip32_hist_L1_half': round(l1, 4), 'pm_nobg_last': round(sl['pm_nobg'], 4), 'pm_nobg_noglim_last': round(sl['pm_nobg_noglim'], 4),
        'hue_purple_noglim_last': round(sl['hue_purple'], 4), 'glim_last': sl['glim'],
        'top_last': [(h, round(v, 2)) for h, v in sl['top'][:8]], 'top_card': [(h, round(v, 2)) for h, v in sc['top'][:8]],
    }
    res['pass'] = {
        'luma_target_50_pm3': abs(sl['luma'] - T['luma_target']) <= 3.0,
        'luma_diff_le_8': abs(res['luma_diff']) <= T['luma_diff_max'],
        'pal_exact_100': sl['pal_exact'] >= T['pal_exact'],
        'hist_l1_half_le_0.5': l1 <= T['hist_l1_half_max'],
        'pm_nobg_noglim_le_8': sl['pm_nobg_noglim'] <= T['pm_nobg_max'],
        'hue_purple_noglim_le_10': sl['hue_purple'] <= T['hue_purple_max'],
        'glim_pixels_identical': bool(sl['glim'] and sl['glim']['match'] == 1.0 and sl['glim']['colored'] == 1.0),
    }
    # 나란히 비교(×2: 1280×720 두 장) + 수치 띠
    panels = [la] + ([load640(bg_p)] if bg_p else []) + [ca]
    sheet = Image.new('RGB', (1296 * len(panels) - 16, 720 + 60), (18, 10, 42))
    for i, pa in enumerate(panels):
        sheet.paste(Image.fromarray(pa).resize((1280, 720), Image.NEAREST), (1296 * i, 0))
    d = ImageDraw.Draw(sheet)
    if bg_p:
        d.text((1304, 728), f"CARD BACKGROUND bg_act1 (judge ref)  L={ref['luma']:.1f}  pal={ref['pal_exact'] * 100:.1f}%  dL={res['luma_diff']:+.1f}  hist L1/2={l1:.3f}", fill=(242, 238, 250))
    d.text((8, 728), f"VIDEO LAST f1499  L={sl['luma']:.1f}  pal={sl['pal_exact'] * 100:.2f}%  pm(noBG,noGlim)={sl['pm_nobg_noglim'] * 100:.1f}%  hue={sl['hue_purple'] * 100:.1f}%  glim={sl['glim']['view'] if sl['glim'] else '-'} {sl['glim']['match'] * 100 if sl['glim'] else 0:.1f}%", fill=(242, 238, 250))
    xs = 1296 * (len(panels) - 1) + 8
    d.text((xs, 744), f"2D CARD SCREEN intro.scenes[1] (bg_act1 + T4 box, ref only)  L={sc['luma']:.1f}  pal={sc['pal_exact'] * 100:.1f}%  dL={sl['luma'] - sc['luma']:+.1f}  L1/2={l1_screen:.3f}", fill=(242, 238, 250))
    d.text((8, 752), 'PASS ' + ' '.join(f"{k}={'Y' if v else 'N'}" for k, v in res['pass'].items()), fill=(255, 224, 58))
    sheet.save(os.path.join(out, 'seam_compare.png'))
    # 휘도 히스토그램 띠 비교는 수치로만(seam.json)
    json.dump(res, open(os.path.join(out, 'seam.json'), 'w'), ensure_ascii=False, indent=1)
    return res


def frames_table(fdir, rng, jout):
    a0, a1 = map(int, rng.split('-'))
    rows = []
    for f in range(a0, a1 + 1):
        p = os.path.join(fdir, f'f_{f:04d}.png')
        if not os.path.exists(p):
            continue
        s = stats(load640(p), glim=f >= 1380)
        rows.append({'frame': f, 'luma': round(s['luma'], 2), 'pal_exact': round(s['pal_exact'], 5), 'pm_nobg': round(s['pm_nobg'], 4),
                     'pm_nobg_noglim': round(s['pm_nobg_noglim'], 4), 'hue_purple': round(s['hue_purple'], 4), 'hue_purple_withglim': round(s['hue_purple_withglim'], 4),
                     'glim': s['glim']})
    summ = {}
    for cut, lo, hi in (('C7', 1110, 1289), ('C8', 1290, 1499)):
        rs = [r for r in rows if lo <= r['frame'] <= hi]
        if not rs:
            continue
        summ[cut] = {k: {'max': max(r[k] for r in rs), 'mean': round(sum(r[k] for r in rs) / len(rs), 4)} for k in ('pm_nobg', 'pm_nobg_noglim', 'hue_purple', 'hue_purple_withglim', 'luma')}
        pq = [r for r in rs if r['frame'] >= 1278]
        if pq:
            summ[cut]['pal_exact_min_after_1278'] = min(r['pal_exact'] for r in pq)
        g = [r for r in rs if r['glim']]
        if g:
            summ[cut]['glim_frames'] = len(g)
            summ[cut]['glim_match_min'] = min(r['glim']['match'] for r in g)
            summ[cut]['glim_positions'] = sorted({(r['glim']['view'], r['glim']['x0'], r['glim']['y0']) for r in g})
    json.dump({'summary': summ, 'rows': rows}, open(jout, 'w'), ensure_ascii=False, indent=1)
    return summ


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--last'); ap.add_argument('--card', default='out/uiq0/cutscene_intro_1_1280x720.png'); ap.add_argument('--bg', default='out/char1/bg_act1_composite.png'); ap.add_argument('--out', default='out/intro3/seam')
    ap.add_argument('--frames'); ap.add_argument('--range', default='1110-1499'); ap.add_argument('--json', default='out/intro3/c/purple.json')
    a = ap.parse_args()
    if a.frames:
        print(json.dumps(frames_table(a.frames, a.range, a.json), ensure_ascii=False, indent=1, default=str))
    if a.last:
        r = seam(a.last, a.card, a.out, a.bg or None)
        print(json.dumps({k: v for k, v in r.items() if k not in ('top_last', 'top_card')}, ensure_ascii=False, indent=1))
        sys.exit(0 if all(r['pass'].values()) else 1)
