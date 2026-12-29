"""UIQ2: 캡처 비교 시트. usage: python3 tools/uiq2_sheetimg.py out.png cols scale file [file ...]  (파일은 out/uiq2/ 기준, 위→아래 cols 개씩)"""
import sys

from PIL import Image, ImageDraw

out, cols, scale = sys.argv[1], int(sys.argv[2]), float(sys.argv[3])
files = sys.argv[4:]
tiles = []
for f in files:
    im = Image.open("out/uiq2/" + f).convert("RGB")
    im = im.resize((int(im.width * scale), int(im.height * scale)), Image.LANCZOS)
    tiles.append((f, im))
w, h = tiles[0][1].size
rows = (len(tiles) + cols - 1) // cols
sheet = Image.new("RGB", (cols * (w + 4) - 4, rows * (h + 4) - 4), (50, 50, 50))
d = ImageDraw.Draw(sheet)
for i, (f, im) in enumerate(tiles):
    x, y = (i % cols) * (w + 4), (i // cols) * (h + 4)
    sheet.paste(im, (x, y))
    d.rectangle((x, y, x + 8 * len(f) + 6, y + 12), fill=(0, 0, 0))
    d.text((x + 3, y + 1), f.replace("_1280x720.png", ""), fill=(255, 255, 255))
sheet.save(out)
print(out, sheet.size)
