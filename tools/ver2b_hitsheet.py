"""VER2b: out/ver2b/<WxH>/fx65/raw 의 타격 연출 프레임(<vp>_<fx>_<tone>_<lv>_<k>.png)을 원형별 시트로(행 = 단계 small/normal/big/crit, 열 = 프레임 1·3·6·12틱).
usage: python3 tools/ver2b_hitsheet.py WxH [배율]  → out/ver2b/sheets/<WxH>/hit_<fx>.png
자르기: 적 3마리 줄 가운데 적(논리 392,168) 둘레 200×150 — 체력 숫자·막대까지 보이게."""
import glob
import json
import os
import re
import sys
from PIL import Image

W = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
res = sys.argv[1]
SCALE = int(sys.argv[2]) if len(sys.argv) > 2 else 2
RAW = f'{W}/out/ver2b/{res}/fx65/raw'
OUT = f'{W}/out/ver2b/sheets/{res}'
os.makedirs(OUT, exist_ok=True)
rect = json.load(open(glob.glob(f'{RAW}/*_shots.json')[0]))['rect']
sx = rect['w'] / 640.0
LV = ['small', 'normal', 'big', 'crit']
CX, CY, CW, CH = 392, 150, 200, 170
by = {}
for f in sorted(glob.glob(f'{RAW}/*.png')):
    m = re.match(r'(pc|touch)_([a-z]+)_([a-z0-9]+)_(small|normal|big|crit)_(\d)\.png$', os.path.basename(f))
    if m:
        by.setdefault(m.group(2), {}).setdefault(m.group(4), {})[int(m.group(5))] = f


def crop(f):
    im = Image.open(f).convert('RGB')
    x0 = int(rect['x'] + (CX - CW / 2) * sx)
    y0 = int(rect['y'] + (CY - CH / 2) * sx)
    c = im.crop((x0, y0, x0 + int(CW * sx), y0 + int(CH * sx)))
    return c.resize((CW * SCALE, CH * SCALE), Image.NEAREST)


for fx, rows in by.items():
    cells = [[crop(rows[lv][k]) for k in sorted(rows[lv])] for lv in LV if lv in rows]
    cw, ch = CW * SCALE, CH * SCALE
    out = Image.new('RGB', (max(len(r) for r in cells) * (cw + 4), len(cells) * (ch + 4)), (40, 20, 60))
    for i, r in enumerate(cells):
        for j, im in enumerate(r):
            out.paste(im, (j * (cw + 4), i * (ch + 4)))
    out.save(f'{OUT}/hit_{fx}.png')
    print(fx, len(cells), 'rows')
