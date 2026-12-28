#!/usr/bin/env python3
"""A7 직업 코인 검수 시트: out/art/job_sheet_1.png (신규 9 앞/뒤 + 같은 종족 기존 코인 비교) + 중복·금지색 점검."""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import coin_emblems as ce  # noqa: E402
from glyphcore import PAL, Image  # noqa: E402
from pxlib import ROOT, contact_sheet  # noqa: E402

spec = json.load(open(os.path.join(ROOT, "data/v2/job_spec.json"), encoding="utf-8"))
ids = [c["id"] for c in spec["newCoins"]]
miss = [i for i in ids if i not in ce.COINS]
print("spec", len(ids), "missing", miss)
seen = {}
for i in ce.COINS:
    for k in (0, 1):
        key = (k, ce.COINS[i][k])
        if key in seen:
            print("DUP", i, seen[key], ce.COINS[i][k])
        seen[key] = i


def tile(cid):
    h, t = ce.COINS[cid]
    a, b = ce.render(h, "h"), ce.render(t, "t")
    im = Image.new("RGBA", (34, 16), (0, 0, 0, 0))
    fa = Image.new("RGBA", (16, 16), PAL[24] + (255,))
    fb = Image.new("RGBA", (16, 16), PAL[12] + (255,))
    fa.alpha_composite(a)
    fb.alpha_composite(b)
    im.alpha_composite(fa, (0, 0))
    im.alpha_composite(fb, (18, 0))
    return im


os.makedirs(os.path.join(ROOT, "out/art"), exist_ok=True)
tiles = [tile(i) for i in ids]
labs = [i[:14] for i in ids]
sh = contact_sheet(tiles, labs, scale=6, cols=3, bg=PAL[2] + (255,))
sh.save(os.path.join(ROOT, "out/art/job_sheet_1.png"))
# 종족 통일감 비교: 신규 + 같은 종족 기존 코인 최대 6장
rows = []
for sp in ("GLM", "MOG", "CAR", "ZIZ", "NUL", "ECH"):
    mine = [i for i in ce.COINS if i.startswith(sp + "_")]
    new = [i for i in mine if i in ids]
    old = [i for i in mine if i not in ids][:5]
    rows += new + old
tl = [tile(i) for i in rows]
sh2 = contact_sheet(tl, [i[:14] for i in rows], scale=5, cols=6, bg=PAL[2] + (255,))
sh2.save(os.path.join(ROOT, "out/art/job_sheet_2.png"))
print("ok")
