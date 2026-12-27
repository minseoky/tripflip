#!/usr/bin/env python3
"""PNG 여러 장을 한 장으로 확대(nearest) 이어 붙인다. 사용: montage.py out.png cell cols file1 file2 ..."""
import sys
from PIL import Image
out, cell, cols = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
files = sys.argv[4:]
rows = (len(files) + cols - 1) // cols
sheet = Image.new('RGB', (cols * cell, rows * cell), (40, 40, 60))
for i, f in enumerate(files):
    im = Image.open(f).convert('RGBA')
    s = min(cell / im.width, cell / im.height)
    im = im.resize((max(1, int(im.width * s)), max(1, int(im.height * s))), Image.NEAREST)
    sheet.paste(im, ((i % cols) * cell + (cell - im.width) // 2, (i // cols) * cell + (cell - im.height) // 2), im)
sheet.save(out)
print(out, sheet.size)
