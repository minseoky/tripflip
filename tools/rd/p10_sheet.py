#!/usr/bin/env python3
"""간단 시트: python3 tools/rd/p10_sheet.py out.png scale cols id [id ...]  (assets/*/<id>.png, 라벨 = 순번)"""
import sys, glob, os
from PIL import Image, ImageDraw
out, scale, cols = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
ids = sys.argv[4:]
root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
if len(ids) == 1 and ids[0].startswith("dir:"):  # dir:portraits → 그 폴더 전체(정렬)
    ids = sorted(os.path.basename(p)[:-4] for p in glob.glob(os.path.join(root, "assets", ids[0][4:], "*.png")))
    print("\n".join("%d %s" % (n, i) for n, i in enumerate(ids)))
ims = []
for i in ids:
    f = glob.glob(os.path.join(root, "assets", "*", i + ".png"))
    ims.append(Image.open(f[0]).convert("RGBA") if f else None)
W = 64 * scale
rows = (len(ids) + cols - 1) // cols
sh = Image.new("RGBA", (cols * W, rows * W), (36, 34, 64, 255))
d = ImageDraw.Draw(sh)
for n, im in enumerate(ims):
    x, y = (n % cols) * W, (n // cols) * W
    if im:
        im = im.resize((W, W), Image.NEAREST)
        sh.alpha_composite(im, (x, y))
    d.text((x + 2, y + 2), str(n), fill=(255, 255, 0, 255))
sh.convert("RGB").save(out)
