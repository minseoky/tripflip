"""A4 아이콘 일괄 빌드: 유물 60·소모품 15·상태·의도·노드·재화 → assets/, 목업 out/art/icons_mock.png

    python3 tools/sprites/build_icons.py
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from PIL import Image
import pxlib
import relics_a, relics_b, icons
from draw import save_asset

ROOT = pxlib.ROOT
INDIGO = pxlib.PAL[2]
BRIGHT = pxlib.PAL[31]


def build():
    items = {}  # id -> (kind, dir, RGBA)
    for k in relics_a.ORDER:
        items['relic_' + k] = ('relic', 'relics', relics_a.R[k]().finish())
    for k in relics_b.ORDER_B:
        items['relic_' + k] = ('relic', 'relics', relics_b.R[k]().finish())
    for k in relics_b.ORDER_S:
        items['consum_' + k] = ('consum', 'consum', relics_b.S[k]().finish())
    for name, (grp, im) in icons.build_all().items():
        items[name] = ('icon', 'icons', im)
    for name, (kind, d, im) in items.items():
        save_asset(im, os.path.join(ROOT, 'assets', d, name + '.png'), kind)
    return items


def mock(items, scale=1):
    sections = [
        ('relic_', 24, 20), ('consum_', 24, 15), ('icon_status_', 12, 19), ('icon_res_', 12, 8),
        ('icon_intent_', 16, 15), ('icon_node_', 16, 28),
    ]
    pad = 3
    W = 0
    rows = []
    for pre, sz, n in sections:
        ims = [im for name, (k, d, im) in items.items() if name.startswith(pre)]
        cols = 20
        rows.append((pre, sz, ims, cols))
    cw_max = 20 * (24 + pad * 2)
    parts = []
    for bg in (INDIGO, BRIGHT):
        y = 0
        H = 0
        for pre, sz, ims, cols in rows:
            nr = (len(ims) + cols - 1) // cols
            H += nr * (sz + pad * 2) + 4
        sh = Image.new('RGBA', (cw_max, H), bg + (255,))
        y = 0
        for pre, sz, ims, cols in rows:
            cell = sz + pad * 2
            for i, im in enumerate(ims):
                sh.alpha_composite(im, ((i % cols) * cell + pad, y + (i // cols) * cell + pad))
            y += ((len(ims) + cols - 1) // cols) * cell + 4
        parts.append(sh)
    out = Image.new('RGBA', (cw_max * 2, parts[0].height), (0, 0, 0, 255))
    out.alpha_composite(parts[0], (0, 0))
    out.alpha_composite(parts[1], (cw_max, 0))
    path = os.path.join(ROOT, 'out', 'art', 'icons_mock.png')
    os.makedirs(os.path.dirname(path), exist_ok=True)
    out.save(path)
    if scale > 1:
        pxlib.upscale(out, scale).save(os.path.join(ROOT, 'out', 'art', 'icons_mock_x%d.png' % scale))
    return path


if __name__ == '__main__':
    items = build()
    print(len(items), 'assets;', mock(items, 2))
