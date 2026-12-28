"""FX36: out/fx36/shots 의 legacy|normal|large 를 가로로 나란히 합쳐 out/fx36/sbs/<모드>_<장면>.png 로 저장(툴팁 부분만 크게 보려면 crop 인자).
usage: python3 tools/fx36_sbs.py [pc|touch] [장면...]"""
import glob
import os
import sys

from PIL import Image, ImageDraw

ROOT = '/w' if os.path.isdir('/w') else os.path.abspath('.')
SRC = f'{ROOT}/out/fx36/shots'
DST = f'{ROOT}/out/fx36/sbs'
os.makedirs(DST, exist_ok=True)
mode = sys.argv[1] if len(sys.argv) > 1 else 'pc'
want = sys.argv[2:]
names = sorted({os.path.basename(p)[len(f'legacy_{mode}_'):-4] for p in glob.glob(f'{SRC}/legacy_{mode}_*.png')})
for n in names:
    if want and n not in want:
        continue
    ims = []
    for lv in ('legacy', 'normal', 'large'):
        p = f'{SRC}/{lv}_{mode}_{n}.png'
        if os.path.exists(p):
            ims.append((lv, Image.open(p).convert('RGB')))
    if len(ims) < 2:
        continue
    w, h = ims[0][1].size
    sheet = Image.new('RGB', (w * len(ims) // 2 + 0, h // 2 + 14), (0, 0, 0))
    for i, (lv, im) in enumerate(ims):
        half = im.resize((w // 2, h // 2), Image.NEAREST)
        sheet.paste(half, (i * (w // 2), 14))
        ImageDraw.Draw(sheet).text((i * (w // 2) + 4, 2), {'legacy': 'before', 'normal': 'after 보통', 'large': 'after 크게'}[lv], fill=(255, 255, 0))
    sheet.save(f'{DST}/{mode}_{n}.png')
    print('sbs', mode, n)
