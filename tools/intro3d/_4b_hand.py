#!/usr/bin/env python3
"""INTRO4B 임시: 손 크롭·주석·손가락 분리 측정(내부 240×135 격자 기준)·MAD 상위 목록.
usage:
  python3 tools/intro3d/_4b_hand.py annot <frame> <out.png> [--hand R|L] [--scale 5] [--note "text"]
  python3 tools/intro3d/_4b_hand.py fingers <frame> <hand R|L>      # 손가락을 가로지르는 선에서 피부 런 길이(내부 px)
  python3 tools/intro3d/_4b_hand.py mad [--top 40] [--thr 6]
"""
import sys, json
from PIL import Image, ImageDraw, ImageFont
import numpy as np

FR = 'out/intro4b/frames'
W, H = 960, 540
FONT = ImageFont.load_default()
BA = None
def anchor():
    global BA
    if BA is None: BA = json.load(open('out/intro4b/body_anchor.json'))
    return BA
def load(f): return Image.open(f'{FR}/f_{f:04d}.png').convert('RGB')
def internal(im):
    """960×540 → 240×135: 4×4 블록 평균(인코딩 번짐 무시)."""
    a = np.asarray(im, dtype=np.float32)
    return a.reshape(135, 4, 240, 4, 3).mean(axis=(1, 3))
def skin_mask(a):
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    return (r > 110) & (r > g + 8) & (g > b + 4) & (r - b > 28) & (r < 250)

def hand_pts(f, hand):
    r = anchor()['rows'][f]['hands'][hand]
    return {k: (v[0] * W, v[1] * H) for k, v in r['scr'].items()}, r

def annot(f, out, hand='R', scale=5, note=''):
    im = load(f)
    pts, r = hand_pts(f, hand)
    xs = [p[0] for k, p in pts.items() if k in ('wrist', 'palm', 'thumbMcp', 'midTip')]
    ys = [p[1] for k, p in pts.items() if k in ('wrist', 'palm', 'thumbMcp', 'midTip')]
    cx, cy = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
    half = max(max(xs) - min(xs), max(ys) - min(ys)) * 0.75 + 60
    x0, y0 = int(max(0, cx - half)), int(max(0, cy - half * 0.75))
    x1, y1 = int(min(W, cx + half)), int(min(H, cy + half * 0.75))
    # 내부 격자에 맞춤(4의 배수)
    x0 -= x0 % 4; y0 -= y0 % 4
    crop = im.crop((x0, y0, x1, y1)).resize(((x1 - x0) * scale, (y1 - y0) * scale), Image.NEAREST)
    d = ImageDraw.Draw(crop)
    # 내부 픽셀 격자(8 px 마다 연한 선)
    for gx in range(0, crop.width, 4 * scale * 2): d.line([(gx, 0), (gx, crop.height)], fill=(40, 40, 40), width=1)
    for gy in range(0, crop.height, 4 * scale * 2): d.line([(0, gy), (crop.width, gy)], fill=(40, 40, 40), width=1)
    col = {'wrist': (0, 255, 0), 'palm': (255, 255, 0), 'thumbMcp': (255, 0, 255), 'midTip': (0, 255, 255), 'elbow': (255, 128, 0)}
    for k, c in col.items():
        px, py = pts[k]
        X, Y = (px - x0) * scale, (py - y0) * scale
        if 0 <= X < crop.width and 0 <= Y < crop.height:
            d.ellipse([X - 5, Y - 5, X + 5, Y + 5], outline=c, width=2)
            d.text((X + 7, Y - 6), k, fill=c, font=FONT)
    # 전완 → 손목 → 중지 끝 선
    for a, b in (('elbow', 'wrist'), ('wrist', 'palm'), ('palm', 'midTip')):
        d.line([((pts[a][0] - x0) * scale, (pts[a][1] - y0) * scale), ((pts[b][0] - x0) * scale, (pts[b][1] - y0) * scale)], fill=(255, 255, 255), width=1)
    hdr = f'f{f} {f/30:.2f}s {hand} pron {r["pron"]} flex {r["flex"]} dev {r["dev"]} elbow {r["elbowAng"]} dorsal {r["dorsalToCam"]} pose {r["pose"]} melt {anchor()["rows"][f]["melt"]}'
    d.rectangle([0, 0, crop.width, 14], fill=(0, 0, 0)); d.text((2, 1), hdr, fill=(255, 255, 0), font=FONT)
    if note:
        d.rectangle([0, crop.height - 16, crop.width, crop.height], fill=(0, 0, 0)); d.text((2, crop.height - 14), note, fill=(255, 200, 200), font=FONT)
    crop.save(out); print(out, crop.size, 'box', (x0, y0, x1, y1))

def fingers(f, hand='R'):
    a = internal(load(f)); m = skin_mask(a)
    pts, r = hand_pts(f, hand)
    # 손바닥 중심 → 중지 끝 방향의 60 % 지점에서, 그 직교 방향으로 선을 그어 피부 런을 센다
    px, py = pts['palm'][0] / 4, pts['palm'][1] / 4
    tx, ty = pts['midTip'][0] / 4, pts['midTip'][1] / 4
    dx, dy = tx - px, ty - py; L = max(1e-6, (dx * dx + dy * dy) ** 0.5); dx, dy = dx / L, dy / L
    out = []
    for frac in (0.45, 0.6, 0.75):
        cx, cy = px + dx * L * frac, py + dy * L * frac
        nx, ny = -dy, dx
        line = []
        for t in range(-40, 41):
            x, y = int(round(cx + nx * t)), int(round(cy + ny * t))
            line.append(bool(m[y, x]) if 0 <= x < 240 and 0 <= y < 135 else False)
        runs, cur, n = [], line[0], 0
        for v in line:
            if v == cur: n += 1
            else: runs.append((cur, n)); cur, n = v, 1
        runs.append((cur, n))
        skin = [n for v, n in runs if v]; gaps = [n for v, n in runs[1:-1] if not v]
        out.append({'frac': frac, 'skin_runs_px': skin, 'gap_runs_px': gaps, 'palm_len_px': round(L, 1)})
    print(json.dumps({'f': f, 'hand': hand, 'lines': out}))

def mad(top=40, thr=6.0):
    rows = [l.split() for l in open('out/intro4b/mad.txt') if l.strip()]
    rows = [(int(a), float(b)) for a, b in rows]
    big = [r for r in rows if r[1] > thr]
    print('frames with MAD >', thr, ':', len(big))
    print(' '.join(f'{f}:{v:.1f}' for f, v in big))
    print('top', top)
    for f, v in sorted(rows, key=lambda r: -r[1])[:top]: print(f, v)

if __name__ == '__main__':
    cmd = sys.argv[1]; a = sys.argv[2:]
    kw = {}
    for k in ('--hand', '--scale', '--note', '--top', '--thr'):
        if k in a:
            i = a.index(k); v = a[i + 1]; del a[i:i + 2]
            kw[k[2:]] = v if k in ('--hand', '--note') else (float(v) if k == '--thr' else int(v))
    if cmd == 'annot': annot(int(a[0]), a[1], **kw)
    elif cmd == 'fingers': fingers(int(a[0]), a[1] if len(a) > 1 else 'R')
    elif cmd == 'mad': mad(**kw)
