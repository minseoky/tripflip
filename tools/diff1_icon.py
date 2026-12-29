#!/usr/bin/env python3
"""DIFF1: icon_intent_heat 한 장만 빌드(assets/icons/*.png + .json)하고 확대 시트 out/diff1/icon_heat_x8.png 를 쓴다.
build_icons.py 는 유물·소모품까지 전부 다시 쓰므로 쓰지 않는다. 사용: python3 tools/diff1_icon.py"""
import os
import sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, 'sprites'))
from PIL import Image  # noqa: E402
import pxlib  # noqa: E402
import icons  # noqa: E402
from draw import save_asset  # noqa: E402

ROOT = pxlib.ROOT
im = icons.INT['in_heat']().finish() if 'in_heat' in icons.INT else icons.INT['heat']().finish()
save_asset(im, os.path.join(ROOT, 'assets', 'icons', 'icon_intent_heat.png'), 'icon')
os.makedirs(os.path.join(ROOT, 'out', 'diff1'), exist_ok=True)
names = ['heat', 'tilt', 'attack', 'jinx', 'debuff', 'hex']
sheet = Image.new('RGBA', (len(names) * 16 * 8 + 8 * (len(names) + 1), 16 * 8 * 2 + 24), pxlib.PAL[2] + (255,))
for row, bg in enumerate((pxlib.PAL[2], pxlib.PAL[31])):
    for i, n in enumerate(names):
        ic = icons.INT[n]().finish() if n in icons.INT else icons.INT['in_' + n]().finish()
        big = ic.resize((128, 128), Image.NEAREST)
        cell = Image.new('RGBA', (128, 128), bg + (255,))
        cell.alpha_composite(big)
        sheet.paste(cell, (8 + i * 136, 8 + row * 136))
sheet.save(os.path.join(ROOT, 'out', 'diff1', 'icon_heat_x8.png'))
print('ok', im.size)
