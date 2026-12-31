"""INTRO3C 시트: 프레임 폴더의 f_*.png 를 640×360(1080p 는 칸 가운데 표본, 그 밖 최근접)으로 줄여 격자로 붙이고 프레임 번호를 찍는다.
usage: python3 tools/intro3d/intro3c_sheet.py <frames_dir> <out.png> [--cols 3] [--range 1110-1499] [--step 1] [--per 24] [--crop x0,y0,x1,y1(640 좌표)] [--scale 1]
--per 를 주면 out 이름 뒤에 _NN 을 붙여 여러 장으로 나눈다(매 프레임 시트).
"""
import argparse, glob, os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from seam_check import load640
from PIL import Image, ImageDraw

ap = argparse.ArgumentParser()
ap.add_argument('dir'); ap.add_argument('out')
ap.add_argument('--cols', type=int, default=3); ap.add_argument('--range'); ap.add_argument('--step', type=int, default=1)
ap.add_argument('--per', type=int, default=0); ap.add_argument('--crop'); ap.add_argument('--scale', type=int, default=1)
a = ap.parse_args()
fs = sorted(glob.glob(os.path.join(a.dir, 'f_*.png')))
fs = [f for f in fs if re.search(r'f_(\d+)\.png$', f)]
num = lambda f: int(re.search(r'f_(\d+)\.png$', f).group(1))
if a.range:
    lo, hi = map(int, a.range.split('-'))
    fs = [f for f in fs if lo <= num(f) <= hi and (num(f) - lo) % a.step == 0]
crop = tuple(map(int, a.crop.split(','))) if a.crop else (0, 0, 640, 360)
W, H = (crop[2] - crop[0]) * a.scale, (crop[3] - crop[1]) * a.scale
groups = [fs[i:i + a.per] for i in range(0, len(fs), a.per)] if a.per else [fs]
for gi, grp in enumerate(groups):
    rows = (len(grp) + a.cols - 1) // a.cols
    sheet = Image.new('RGB', (W * a.cols + 2 * (a.cols - 1), H * rows + 2 * (rows - 1)), (255, 255, 255))
    d = ImageDraw.Draw(sheet)
    for i, f in enumerate(grp):
        im = Image.fromarray(load640(f)).crop(crop).resize((W, H), Image.NEAREST)
        x, y = (i % a.cols) * (W + 2), (i // a.cols) * (H + 2)
        sheet.paste(im, (x, y))
        d.rectangle([x, y, x + 46, y + 13], fill=(0, 0, 0))
        d.text((x + 3, y + 1), str(num(f)), fill=(255, 255, 0))
    out = a.out if not a.per else re.sub(r'\.png$', f'_{gi:02d}.png', a.out)
    sheet.save(out)
    print(out, len(grp))
