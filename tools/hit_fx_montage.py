#!/usr/bin/env python3
"""FX64 조사용: 적 피해가 있는 코인의 앞/뒷면 아트를 한 장에 모아 본다(읽기 전용, 새 파일만 out/fx64 에 씀)."""
import json, os, sys
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
coins = json.load(open(os.path.join(ROOT, 'data/v2/coins.json'), encoding='utf-8'))['coins']

def has_dmg(effs):
    for e in effs or []:
        if e.get('op') == 'damage' and e.get('target', 'enemy') != 'player':
            return True
        if e.get('op') == 'if' and (has_dmg(e.get('then')) or has_dmg(e.get('else'))):
            return True
    return False

rows = [c for c in coins if any(has_dmg(c['faces'][f].get('instant')) or has_dmg(c['faces'][f].get('payout')) for f in 'HT')]
S = 4  # 확대 배율
CELL = 32 * S + 8
COLS = 10
W = COLS * (CELL * 2 + 12)
H = ((len(rows) + COLS - 1) // COLS) * (CELL + 22)
sheet = Image.new('RGBA', (W, H), (5, 3, 15, 255))
d = ImageDraw.Draw(sheet)
for i, c in enumerate(rows):
    col, row = i % COLS, i // COLS
    x0 = col * (CELL * 2 + 12)
    y0 = row * (CELL + 22)
    for k, f in enumerate('ht'):
        p = os.path.join(ROOT, 'assets/coins', f"{c['art']}_{f}.png")
        if os.path.exists(p):
            im = Image.open(p).convert('RGBA')
            im = im.resize((im.width * S, im.height * S), Image.NEAREST)
            sheet.alpha_composite(im, (x0 + k * CELL + 4, y0 + 4))
    d.text((x0 + 4, y0 + CELL + 4), f"{i:02d} {c['id']}", fill=(242, 238, 250, 255))
os.makedirs(os.path.join(ROOT, 'out/fx64'), exist_ok=True)
out = os.path.join(ROOT, 'out/fx64/coins_sheet.png')
sheet.save(out)
print(out, sheet.size, len(rows))
for i, c in enumerate(rows):
    print(f"{i:02d} {c['id']} {c['name']}")
