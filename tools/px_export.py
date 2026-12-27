"""PX3: pixelcore 캡처 → 게임 배경 레이어 PNG (P 모드, 확장 팔레트 ≤ MAXC색, far 불투명 / mid·near 알파 0·255).

    python3 tools/px_export.py <outdir> <slug> far=<final.png> [mid=<final.png>:<depth.png>] [near=<final.png>:<depth.png>] [--max 96]

mid/near 는 `?only=<그 평면만>` 으로 찍은 final 과 depth 를 쓴다: depth 뷰가 검정(0) 이면 빈 하늘 = 투명.
출력: <outdir>/bg_<slug>_<layer>.png. 색이 MAXC 를 넘으면 중앙절단으로 줄인다(디더 없음; 줄인 사실을 출력).
"""
import os
import sys
import numpy as np
from PIL import Image


def quant(rgb, alpha, maxc):
    """rgb: (H,W,3) uint8, alpha: (H,W) bool. → P 모드 이미지(투명 인덱스는 마지막)."""
    h, w, _ = rgb.shape
    cols = np.unique(rgb[alpha].reshape(-1, 3), axis=0) if alpha.any() else np.zeros((0, 3), np.uint8)
    reduced = False
    if len(cols) > maxc:
        reduced = True
        im = Image.fromarray(rgb)
        q = im.quantize(colors=maxc, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
        rgb = np.array(q.convert("RGB"))
        cols = np.unique(rgb[alpha].reshape(-1, 3), axis=0)
    lut = {tuple(c): i for i, c in enumerate(cols)}
    idx = np.zeros((h, w), np.uint8)
    t = len(cols)
    flat = rgb.reshape(-1, 3)
    out = np.full(h * w, t, np.uint8)
    am = alpha.reshape(-1)
    keys = [tuple(c) for c in flat[am]]
    out[am] = [lut[k] for k in keys]
    im = Image.new("P", (w, h))
    pal = [v for c in cols for v in c] + [0, 0, 0]
    im.putpalette(pal + [0] * (768 - len(pal)))
    im.putdata(out.tolist())
    return im, t, len(cols), reduced


def main():
    a = [x for x in sys.argv[1:]]
    maxc = 96
    if "--max" in a:
        i = a.index("--max")
        maxc = int(a[i + 1])
        del a[i:i + 2]
    outdir, slug = a[0], a[1]
    os.makedirs(outdir, exist_ok=True)
    for spec in a[2:]:
        layer, files = spec.split("=")
        fs = files.split(":")
        rgb = np.array(Image.open(fs[0]).convert("RGB"))
        if len(fs) > 1:
            d = np.array(Image.open(fs[1]).convert("L"))
            alpha = d > 0
        else:
            alpha = np.ones(rgb.shape[:2], bool)
        im, t, n, red = quant(rgb, alpha, maxc)
        p = os.path.join(outdir, "bg_%s_%s.png" % (slug, layer))
        if len(fs) > 1:
            im.save(p, optimize=True, transparency=t)
        else:
            im.save(p, optimize=True)
        print("%s: %d colors%s, alpha %.1f%%" % (p, n, " (reduced)" if red else "", 100 * alpha.mean()))


if __name__ == "__main__":
    main()
