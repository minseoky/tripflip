"""FX7: out/fx7/<dir>/f*.png 프레임을 한 장의 컨택트 시트로 묶는다(호스트 Python+PIL).
usage: python3 tools/fx7_sheet.py <dir> [cols=4] [first=0] [last=999] [crop=x0,y0,x1,y1] [scale=0.5]"""
import os
import sys

from PIL import Image, ImageDraw

d = sys.argv[1]
cols = int(sys.argv[2]) if len(sys.argv) > 2 else 4
first = int(sys.argv[3]) if len(sys.argv) > 3 else 0
last = int(sys.argv[4]) if len(sys.argv) > 4 else 999
crop = tuple(int(v) for v in sys.argv[5].split(',')) if len(sys.argv) > 5 else (0, 100, 1280, 520)
scale = float(sys.argv[6]) if len(sys.argv) > 6 else 0.5
root = f'/home/agent/work/tripflip/out/fx7/{d}'
files = sorted(f for f in os.listdir(root) if f.startswith('f') and f.endswith('.png'))
files = [f for f in files if first <= int(f[1:4]) <= last]
ims = []
for f in files:
    im = Image.open(f'{root}/{f}').convert('RGB').crop(crop)
    im = im.resize((int(im.width * scale), int(im.height * scale)), Image.NEAREST)
    ImageDraw.Draw(im).text((4, 2), f'{f[1:4]} ({int(f[1:4]) * 100}ms)', fill=(255, 255, 0))
    ims.append(im)
if not ims:
    sys.exit('no frames')
w, h = ims[0].size
rows = (len(ims) + cols - 1) // cols
sheet = Image.new('RGB', (w * cols, h * rows), (0, 0, 0))
for i, im in enumerate(ims):
    sheet.paste(im, ((i % cols) * w, (i // cols) * h))
out = f'/home/agent/work/tripflip/out/fx7/sheet_{d}_{first}_{min(last, int(files[-1][1:4]))}.png'
sheet.save(out)
print(out, sheet.size)
