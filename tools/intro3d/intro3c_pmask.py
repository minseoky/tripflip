"""INTRO3C 진단: 보라 픽셀 위치 마스크(자홍 = 지각 보라 255–330°, 초록 = trip32 보라·마젠타 계열 중 지각 보라 아님) + 상위 색.
usage: python3 tools/intro3d/intro3c_pmask.py frame.png [...]  → frame_pmask.png
"""
import sys, os
from collections import Counter
sys.path.insert(0, os.path.dirname(__file__))
from seam_check import load640, stats, classify, hue_sat, TRIP32, PURPLE, MAGENTA, luma, np, Image

for f in sys.argv[1:]:
    a = load640(f)
    s = stats(a)
    idx, ex = classify(a)
    h, sat, v = hue_sat(a)
    hp = (h >= 255) & (h <= 330) & (sat > 0.25) & (v > 0.06) & ~np.isin(idx, [0, 1, 2])
    pm = np.isin(idx, list(PURPLE | MAGENTA))
    o = a.copy() // 3
    o[hp] = [255, 0, 255]
    o[pm & ~hp] = [0, 255, 0]
    out = os.path.splitext(f)[0] + '_pmask.png'
    Image.fromarray(o).resize((1280, 720), Image.NEAREST).save(out)
    print(os.path.basename(f), 'L=%.1f' % luma(a).mean(), 'glim', s['glim'], 'hue', Counter(TRIP32[i] for i in idx[hp]).most_common(5), 'pm', Counter(TRIP32[i] for i in idx[pm]).most_common(5))
