"""INTRO4A 임시: 필수 산출 이름으로 복사 + compare_hands.png(HD 등 위 / lofi 아래, 위 행 현재·아래 행 외부) 생성."""
import os, shutil
from PIL import Image, ImageDraw
S = 'out/intro4a/try1'; O = 'out/intro4a'
for p in ('open', 'fist', 'grip'):
    for r in ('lofi', 'hd'):
        shutil.copy(f'{S}/xr_{p}_{r}_dorsal3q.png', f'{O}/hand_{p}_{r}.png')
def sheet(res, view):
    tiles = []
    for w in ('cur', 'xr'):
        for p in ('open', 'fist', 'grip'):
            im = Image.open(f'{S}/{w}_{p}_{res}_{view}.png').convert('RGB').crop((480, 0, 1440, 1080))
            im = im.resize((400, 450), Image.NEAREST if res == 'lofi' else Image.LANCZOS)
            ImageDraw.Draw(im).text((5, 4), f'{"current" if w == "cur" else "webxr"} {p} {res} {view}', fill=(255, 255, 0))
            tiles.append(im)
    s = Image.new('RGB', (1200, 900))
    for i, t in enumerate(tiles): s.paste(t, ((i % 3) * 400, (i // 3) * 450))
    return s
views = [('hd', 'dorsal3q'), ('lofi', 'dorsal3q'), ('hd', 'palm'), ('lofi', 'far')]
sheets = [sheet(*v) for v in views]
out = Image.new('RGB', (2400, 1800))
for i, s in enumerate(sheets): out.paste(s, ((i % 2) * 1200, (i // 2) * 900))
out.save(f'{O}/compare_hands.png'); print(out.size)
