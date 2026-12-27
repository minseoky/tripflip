#!/usr/bin/env python3
"""글롭으로 PNG 를 모아 한 장으로. 사용: montage_glob.py out.png cell cols 'glob' [더 많은 glob]"""
import sys, glob
from PIL import Image
out, cell, cols = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
files = []
for g in sys.argv[4:]:
    files += sorted(glob.glob(g))
rows = (len(files) + cols - 1) // cols
sheet = Image.new('RGB', (cols * cell, rows * cell), (40, 40, 60))
for i, f in enumerate(files):
    im = Image.open(f).convert('RGBA')
    s = min(cell / im.width, cell / im.height)
    im = im.resize((max(1, int(im.width * s)), max(1, int(im.height * s))), Image.NEAREST)
    sheet.paste(im, ((i % cols) * cell + (cell - im.width) // 2, (i // cols) * cell + (cell - im.height) // 2), im)
sheet.save(out)
print(out, sheet.size, len(files))
