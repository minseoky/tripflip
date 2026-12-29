"""UIQ2: 배경 세트 합성 컨택트 시트. usage: python3 tools/uiq2_sheet.py out.png slug [slug ...]  (far→mid→near 합성, 스크롤 0, 2열)
slug 뒤에 @far 를 붙이면 far 만."""
import os
import sys
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'sprites', 'bg'))
import bglib as B  # noqa: E402

out = sys.argv[1]
tiles = []
for spec in sys.argv[2:]:
    slug, _, only = spec.partition('@')
    comp = None
    for ly in ('far', 'mid', 'near'):
        if only and ly != only:
            continue
        p = 'assets/bg/bg_%s_%s.png' % (slug, ly)
        if not os.path.exists(p):
            continue
        a = B.load_layer(p)
        if comp is None:
            comp = a.copy()
        else:
            m = a != B.T
            comp[m] = a[m]
    tiles.append(Image.fromarray(B.PAL_RGB[comp], 'RGB'))
cols = 2
rows = (len(tiles) + cols - 1) // cols
sheet = Image.new('RGB', (640 * cols + 4 * (cols - 1), 360 * rows + 4 * (rows - 1)), (60, 60, 60))
for i, t in enumerate(tiles):
    sheet.paste(t, ((i % cols) * 644, (i // cols) * 364))
sheet.save(out)
print(out, sheet.size)
