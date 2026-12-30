"""INTRO2B 전역 저해상도 비교·크롤 정량.

usage:
  python3 tools/intro3d/intro2b_compare.py sheet  --dir out/intro2b/stills --frame 165 [--crop x0,y0,w,h] --out out/intro2b/review/s165.png
  python3 tools/intro3d/intro2b_compare.py crawl  --dir out/intro2b/stills --triples 60,285,400,444 --json out/intro2b/crawl.json
  python3 tools/intro3d/intro2b_compare.py final  --dir out/intro2b/stills --frame 286 --out out/intro2b/compare.png

파일 이름 규약: <dir>/g<높이>_<NNNN>.png, g0 = 원본(lofi.global 끔). 단계 = 0 360 216 135.
크롤 정의(내부 격자에서): 출력 프레임을 내부 픽셀 중심에서 점 샘플(최근접 확대의 역 — 손실 없음), 원본(g0)은 640×360 박스 평균.
  윤곽 픽셀 = 휘도 기울기(오른쪽·아래 이웃 차 최대) > 24 (0..255).
  윤곽 변화율 = |(E_n ∪ E_n+1) ∩ {|L_n − L_n+1| > 24}| / |E_n ∪ E_n+1|  — 윤곽 근처에서 픽셀 값이 바뀐 비율.
  계단 이동 = 윤곽 픽셀 집합 대칭차 / 합집합(윤곽 모양이 바뀐 비율, 값 무관).
24 는 5bit 디더 한 단계(8.2)·그레인(±3.8)의 두 배 이상이라 잡음이 아닌 '면이 바뀐' 픽셀만 센다.
"""
import argparse, json, os
import numpy as np
from PIL import Image, ImageDraw

LEVELS = [0, 360, 216, 135]
NAMES = {0: 'original 1080p', 360: 'v1 640x360', 216: 'v2 384x216', 135: 'v3 240x135'}
TH = 24


def load(d, gh, n):
    return Image.open(os.path.join(d, f'g{gh}_{n:04d}.png')).convert('RGB')


def internal(img, gh):
    a = np.asarray(img).astype(np.float32)
    if gh == 0:   # 원본: 640×360 박스 평균(비교 기준 격자)
        return a.reshape(360, 3, 640, 3, 3).mean(axis=(1, 3))
    k = 1080 // gh
    return a[k // 2::k, k // 2::k]


def luma(a):
    return a[..., 0] * 0.2126 + a[..., 1] * 0.7152 + a[..., 2] * 0.0722


def edges(L):
    g = np.zeros_like(L)
    g[:, :-1] = np.abs(L[:, 1:] - L[:, :-1])
    g[:-1, :] = np.maximum(g[:-1, :], np.abs(L[1:, :] - L[:-1, :]))
    return g > TH


def runlen(m):
    """행마다 True 연속 구간의 길이를 그 구간 픽셀에 써 넣는다(가로 방향)."""
    out = np.zeros(m.shape, np.int32)
    for y in range(m.shape[0]):
        r = m[y].astype(np.int8)
        dlt = np.diff(np.concatenate([[0], r, [0]]))
        s, e = np.where(dlt == 1)[0], np.where(dlt == -1)[0]
        for a, b in zip(s, e):
            out[y, a:b] = b - a
    return out


def crawl_pair(d, gh, n):
    A, B = luma(internal(load(d, gh, n), gh)), luma(internal(load(d, gh, n + 1), gh))
    ea, eb = edges(A), edges(B)
    u = ea | eb
    ch = np.abs(A - B) > TH
    nu = max(int(u.sum()), 1)
    # 출력 px 기준 크롤 폭: 바뀐 출력 픽셀 수 / 출력 윤곽 길이(px). 원본은 윤곽이 1–2 px 띠로 매끈히 미끄러지고,
    # 저해상도는 내부 픽셀 덩어리(k×k)가 통째로 뒤집혀 띠가 넓고 끊긴다 = "뭉개지는 픽셀 집합"의 크기
    oa = np.asarray(load(d, gh, n)).astype(np.int16); ob = np.asarray(load(d, gh, n + 1)).astype(np.int16)
    m = np.abs(oa - ob).max(axis=2) > TH
    th = np.minimum(runlen(m), runlen(m.T).T)[m]   # 바뀐 픽셀마다 가로·세로 연속 길이 중 짧은 쪽 = 뒤집힌 덩어리 두께
    return {'flip_px': float(np.median(th)) if th.size else 0.0,'edge_px': int(u.sum()), 'edge_change': round(float((u & ch).sum()) / nu, 4),
            'edge_shift': round(float((ea ^ eb).sum()) / nu, 4), 'all_change': round(float(ch.mean()), 4)}


def label(img, text):
    dr = ImageDraw.Draw(img)
    dr.rectangle([0, 0, 8 * len(text) + 10, 18], fill=(0, 0, 0))
    dr.text((5, 3), text, fill=(255, 255, 255))
    return img


def sheet(d, n, crop, out, levels=LEVELS):
    tiles = []
    for gh in levels:
        im = load(d, gh, n)
        if crop:
            x, y, w, h = crop
            im = im.crop((x, y, x + w, y + h))
        else:
            im = im.resize((960, 540), Image.LANCZOS)
        tiles.append(label(im, f'{NAMES[gh]}  f{n}'))
    w, h = tiles[0].size
    S = Image.new('RGB', (w * 2, h * 2))
    for i, t in enumerate(tiles):
        S.paste(t, ((i % 2) * w, (i // 2) * h))
    os.makedirs(os.path.dirname(out), exist_ok=True)
    S.save(out)


def diff_img(d, gh, n, size):
    a = np.asarray(load(d, gh, n)).astype(np.int16)
    b = np.asarray(load(d, gh, n + 1)).astype(np.int16)
    m = (np.abs(a - b).max(axis=2) > TH)
    base = (luma(a.astype(np.float32)) * 0.35).astype(np.uint8)
    rgb = np.stack([base, base, base], -1)
    rgb[m] = (255, 60, 200)
    return Image.fromarray(rgb).resize(size, Image.NEAREST)


def final(d, n, out):
    # 위: 원본·v1·v2·v3 같은 프레임(각 960×540), 아래: 같은 순서의 n→n+1 차분(바뀐 픽셀 마젠타)
    W, H = 960, 540
    S = Image.new('RGB', (W * 4, H * 2))
    for i, gh in enumerate(LEVELS):
        im = load(d, gh, n).resize((W, H), Image.NEAREST if gh else Image.LANCZOS)
        S.paste(label(im, f'{NAMES[gh]}  f{n}'), (i * W, 0))
        r = crawl_pair(d, gh, n)
        S.paste(label(diff_img(d, gh, n, (W, H)), f'diff f{n}->f{n + 1}  edge change {r["edge_change"] * 100:.0f}%'), (i * W, H))
    os.makedirs(os.path.dirname(out) or '.', exist_ok=True)
    S.save(out)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('cmd', choices=['sheet', 'crawl', 'final'])
    ap.add_argument('--dir', default='out/intro2b/stills')
    ap.add_argument('--frame', type=int)
    ap.add_argument('--crop')
    ap.add_argument('--out')
    ap.add_argument('--triples', default='60,285,400,444')
    ap.add_argument('--json')
    a = ap.parse_args()
    if a.cmd == 'sheet':
        sheet(a.dir, a.frame, [int(x) for x in a.crop.split(',')] if a.crop else None, a.out)
    elif a.cmd == 'final':
        final(a.dir, a.frame, a.out)
    else:
        rows = []
        for n0 in [int(x) for x in a.triples.split(',')]:
            for gh in LEVELS:
                for n in (n0, n0 + 1):
                    rows.append({'frame': n, 'gh': gh, **crawl_pair(a.dir, gh, n)})
        for r in rows:
            print(f"f{r['frame']:>3}->{r['frame'] + 1:<3} {NAMES[r['gh']]:<15} edge_px {r['edge_px']:>6}  edge_change {r['edge_change'] * 100:5.1f}%  edge_shift {r['edge_shift'] * 100:5.1f}%  flip {r['flip_px']:4.1f}px  all {r['all_change'] * 100:5.2f}%")
        if a.json:
            json.dump(rows, open(a.json, 'w'), indent=1)


if __name__ == '__main__':
    main()
