"""UIQ6 아이콘 시트: assets/icons 의 상태 8종·의도 16종을 x4 로 (indigo 알약 바탕 / 밝은 바탕 / 흑백) 나란히.

    python3 tools/sprites/uiq6_sheet.py out/uiq6/icons_sheet_x4.png [--blind out/uiq6/blind]
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from PIL import Image, ImageDraw
import pxlib

R = pxlib.ROOT
STATUS8 = ['strength', 'weak', 'vulnerable', 'melt', 'spikes', 'blessed', 'jinx', 'ember']
INTENTS = ['attack', 'attack_heavy', 'defend', 'buff', 'debuff', 'vibe', 'luck_down', 'jinx', 'hex', 'glitch',
           'tilt', 'summon', 'unknown', 'stun', 'special']
S = 4


def load(name):
    p = os.path.join(R, 'assets', 'icons', name + '.png')
    return Image.open(p).convert('RGBA') if os.path.exists(p) else None


def pill(im, bg, scale):
    """알약: 아이콘 + 2px 여백 위에 bg(indigo) 둥근 사각."""
    w, h = im.size
    pad = 2
    base = Image.new('RGBA', (w + pad * 2, h + pad * 2), (0, 0, 0, 0))
    d = ImageDraw.Draw(base)
    d.rounded_rectangle((0, 0, base.width - 1, base.height - 1), radius=3, fill=bg + (255,))
    base.alpha_composite(im, (pad, pad))
    return pxlib.upscale(base, scale)


def gray(im):
    out = im.copy()
    px = out.load()
    for y in range(out.height):
        for x in range(out.width):
            r, g, b, a = px[x, y]
            v = int(0.299 * r + 0.587 * g + 0.114 * b)
            px[x, y] = (v, v, v, a)
    return out


def sheet(names, path, scale=S, cols=8):
    rows = []
    for variant in ('indigo', 'bright', 'gray'):
        ims = []
        for n in names:
            im = load('icon_status_' + n if n in STATUS8 or n == 'ember' else n)
            if im is None:
                im = Image.new('RGBA', (12, 12), (255, 0, 0, 255))
            if variant == 'gray':
                im = gray(im)
            bg = {'indigo': pxlib.PAL[2], 'bright': pxlib.PAL[31], 'gray': pxlib.PAL[2]}[variant]
            ims.append(pill(im, bg, scale))
        rows.append(ims)
    cw = max(i.width for r in rows for i in r) + 8
    ch = max(i.height for r in rows for i in r) + 8
    out = Image.new('RGBA', (cw * len(names), ch * 3), (18, 10, 42, 255))
    for ri, r in enumerate(rows):
        for ci, im in enumerate(r):
            out.alpha_composite(im, (ci * cw + 4, ri * ch + 4))
    out.save(path)
    return out


if __name__ == '__main__':
    path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(R, 'out', 'uiq6', 'icons_sheet_x4.png')
    os.makedirs(os.path.dirname(path), exist_ok=True)
    sheet(STATUS8, path)
    base = path[:-4]
    ints = ['icon_intent_' + k for k in INTENTS]
    sheet(ints, base + '_intent.png')
    print(path)
