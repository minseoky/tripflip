#!/usr/bin/env python3
"""A6 저주 코인 검수 시트(16/장): out/art/curse_sheet_N.png + 중복·금지색 점검."""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import coin_emblems as ce  # noqa: E402
import glyphs  # noqa: E402
from glyphcore import PAL, Image  # noqa: E402
from pxlib import ROOT, contact_sheet  # noqa: E402

spec = json.load(open(os.path.join(ROOT, "data/v2/curse_spec.json"), encoding="utf-8"))
ids = [c["id"] for c in spec["curses"]] + [c["id"] for c in spec["supportCoins"]]
miss = [i for i in ids if i not in ce.COINS]
print("spec", len(ids), "missing", miss)
seen = {}
for i in ce.COINS:
    for k in (0, 1):
        s = ce.COINS[i][k]
        key = (k, s)
        if key in seen:
            print("DUP", i, seen[key], s)
        seen[key] = i
tiles, labs = [], []
for i in ids:
    h, t = ce.COINS[i]
    a, b = ce.render(h, "h"), ce.render(t, "t")
    tile = Image.new("RGBA", (34, 16), (0, 0, 0, 0))
    fa = Image.new("RGBA", (16, 16), PAL[24] + (255,))
    fb = Image.new("RGBA", (16, 16), PAL[12] + (255,))
    fa.alpha_composite(a)
    fb.alpha_composite(b)
    tile.alpha_composite(fa, (0, 0))
    tile.alpha_composite(fb, (18, 0))
    tiles.append(tile)
    labs.append(i[:14])
os.makedirs(os.path.join(ROOT, "out/art"), exist_ok=True)
for n in range(0, len(tiles), 16):
    sh = contact_sheet(tiles[n:n + 16], labs[n:n + 16], scale=6, cols=4, bg=PAL[2] + (255,))
    p = os.path.join(ROOT, "out/art/curse_sheet_%d.png" % (n // 16 + 1))
    sh.save(p)
    print(p)
