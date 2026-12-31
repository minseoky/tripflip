"""CHAR2: 글림 깜빡임 전/후 비교 캡처. aliens.js 의 analyzeSprite(전: 기본 / 후: starPupil)를 node 로 불러 같은 채움 규칙으로 시뮬한다.
usage: python3 tools/char2/blink_sim.py  → out/char2/blink_species_glim.png, blink_portrait_glim.png (열림 | 전 | 후, ×8)
"""
import json
import os
import subprocess
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
PAL = [l.strip() for l in open(os.path.join(ROOT, 'palette', 'trip32.hex')) if l.strip()]


def eyes(rel, star):
    out = subprocess.run(['node', os.path.join(ROOT, 'tools', 'char2', 'eyes_dump.mjs'), rel, '1' if star else '0'], capture_output=True, text=True, check=True).stdout
    return json.loads(out)


def rgb(i):
    h = PAL[i].lstrip('#')
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), 255)


def blink(im, es):
    b = im.copy()
    px = b.load()
    for e in es:
        for p in e['pixels']:
            px[p % 64, p // 64] = rgb(e['fill'])
    return b


def main():
    k = 8
    for name, rel in [('species_glim', 'assets/species/species_glim.png'), ('portrait_glim', 'assets/portraits/portrait_glim.png')]:
        im = Image.open(os.path.join(ROOT, rel)).convert('RGBA')
        sub = rel.split('assets/')[1]
        panels = [im, blink(im, eyes(sub, False)), blink(im, eyes(sub, True))]
        sheet = Image.new('RGBA', (64 * k * 3 + 16, 64 * k), (18, 10, 42, 255))
        for i, p in enumerate(panels):
            sheet.alpha_composite(p.resize((64 * k, 64 * k), Image.NEAREST), (i * (64 * k + 8), 0))
        sheet.save(os.path.join(ROOT, 'out', 'char2', f'blink_{name}.png'))
        print('saved', name)


if __name__ == '__main__':
    main()
