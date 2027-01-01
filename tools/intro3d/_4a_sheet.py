"""INTRO4A 임시: 손 비교 시트. usage: _4a_sheet.py SRCDIR OUT.png VIEW RES [crop]
행 = cur/xr, 열 = open/fist/grip. RES=hd(축소) | lofi(원본 1920×1080 최근접 그대로 중앙 크롭)"""
import sys, os
from PIL import Image, ImageDraw
src, out, view, res = sys.argv[1:5]
crop = len(sys.argv) > 5
rows = ['cur', 'xr']; cols = ['open', 'fist', 'grip']
tiles = []
for r in rows:
    for c in cols:
        im = Image.open(os.path.join(src, f'{r}_{c}_{res}_{view}.png')).convert('RGB')
        if crop:
            im = im.crop((480, 0, 1440, 1080))          # 손이 있는 가운데 960×1080
        w = 480 if res == 'hd' else (im.width if crop else 640)
        h = int(im.height * w / im.width)
        im = im.resize((w, h), Image.NEAREST if res == 'lofi' else Image.LANCZOS)
        ImageDraw.Draw(im).text((6, 4), f'{"current" if r == "cur" else "webxr generic-hand"} / {c} / {res}', fill=(255, 255, 0))
        tiles.append(im)
W = tiles[0].width; H = tiles[0].height
sheet = Image.new('RGB', (W * 3, H * 2))
for i, t in enumerate(tiles):
    sheet.paste(t, ((i % 3) * W, (i // 3) * H))
sheet.save(out)
print(out, sheet.size)
