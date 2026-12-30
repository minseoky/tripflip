"""INTRO3A 진단: 지각 보라 픽셀(asset_sheets.py 와 같은 정의)을 마젠타로 칠한 마스크 PNG 와 상위 색 목록.
usage: python3 tools/intro3d/purple_mask.py <png> [out.png]"""
import sys
from collections import Counter
import numpy as np
from PIL import Image

src = sys.argv[1]
dst = sys.argv[2] if len(sys.argv) > 2 else src[:-4] + '_purplemask.png'
im = np.asarray(Image.open(src).convert('RGB')).astype(np.float32) / 255
mx, mn = im.max(2), im.min(2)
sat = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-6), 0)
rr, gg, bb = im[..., 0], im[..., 1], im[..., 2]
dlt = np.maximum(mx - mn, 1e-6)
hue = np.where(mx == rr, ((gg - bb) / dlt) % 6, np.where(mx == gg, (bb - rr) / dlt + 2, (rr - gg) / dlt + 4)) * 60
lit = mx > 0.12
m = (hue >= 255) & (hue <= 330) & (sat > 0.25) & lit
out = (im * 255 * 0.35).astype(np.uint8)
out[m] = (255, 0, 255)
Image.fromarray(out).save(dst)
cols = Counter(tuple(int(v * 255) for v in im[y, x]) for y, x in zip(*np.nonzero(m)))
print({'purple_px': int(m.sum()), 'lit_px': int(lit.sum()), 'top_colors': cols.most_common(6), 'mask': dst})
