"""INTRO3E 검토 시트: f_*.png 를 640×360 격자(seam_check.load640)로 읽어 칸 크기(--size)로 줄이거나(BOX) 잘라(--crop, 640 좌표) 격자로 붙이고
프레임 번호·컷 id 를 찍는다. intro3c_sheet.py 와 같은 입력, 칸 크기 지정만 다르다(개요 6×5 를 한 화면에 읽을 크기로).
usage: python3 tools/intro3d/intro3e_sheet.py <frames_dir> <out.png> [--range 0-1499] [--step 5] [--cols 6] [--per 30] [--size 320x180] [--crop x0,y0,x1,y1] [--list 1,2,3]
"""
import argparse, json, os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from seam_check import load640
from PIL import Image, ImageDraw

ap = argparse.ArgumentParser()
ap.add_argument('dir'); ap.add_argument('out')
ap.add_argument('--range'); ap.add_argument('--step', type=int, default=1); ap.add_argument('--list')
ap.add_argument('--cols', type=int, default=6); ap.add_argument('--per', type=int, default=0)
ap.add_argument('--size', default=None); ap.add_argument('--crop')
ap.add_argument('--timeline', default='assets/intro3d/timeline_1500.json')
a = ap.parse_args()
cuts = json.load(open(a.timeline))['cutTable']
cut_of = lambda f: next((c['id'] for c in cuts if c['start'] <= f <= c['end']), '')
if a.list:
    nums = [int(x) for x in a.list.split(',')]
else:
    lo, hi = map(int, a.range.split('-'))
    nums = list(range(lo, hi + 1, a.step))
nums = [n for n in nums if os.path.exists(os.path.join(a.dir, f'f_{n:04d}.png'))]
crop = tuple(map(int, a.crop.split(','))) if a.crop else (0, 0, 640, 360)
cw, ch = crop[2] - crop[0], crop[3] - crop[1]
W, H = map(int, a.size.split('x')) if a.size else (cw, ch)
groups = [nums[i:i + a.per] for i in range(0, len(nums), a.per)] if a.per else [nums]
for gi, grp in enumerate(groups):
    rows = (len(grp) + a.cols - 1) // a.cols
    sheet = Image.new('RGB', (W * a.cols + 2 * (a.cols - 1), H * rows + 2 * (rows - 1)), (255, 255, 255))
    d = ImageDraw.Draw(sheet)
    for i, n in enumerate(grp):
        im = Image.fromarray(load640(os.path.join(a.dir, f'f_{n:04d}.png'))).crop(crop)
        if (W, H) != (cw, ch):
            im = im.resize((W, H), Image.NEAREST if W >= cw else Image.BOX)
        x, y = (i % a.cols) * (W + 2), (i // a.cols) * (H + 2)
        sheet.paste(im, (x, y))
        lab = f'{n} {cut_of(n)}'
        d.rectangle([x, y, x + 7 * len(lab) + 4, y + 12], fill=(0, 0, 0))
        d.text((x + 2, y + 1), lab, fill=(255, 255, 0))
    out = a.out if not a.per else re.sub(r'\.png$', f'_{gi:02d}.png', a.out)
    sheet.save(out)
    print(out, len(grp))
