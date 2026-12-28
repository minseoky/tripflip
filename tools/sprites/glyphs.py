#!/usr/bin/env python3
"""코인 엠블럼 글리프 라이브러리 진입점. 규칙·색은 glyphcore.py 독스트링 참고.
    from glyphs import emblem, MOTIFS
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from glyphcore import *  # noqa: F401,F403,E402
from glyphcore import MOTIFS, emblem, used_colors, PAL, Image  # noqa: F401,E402
import glyph_maps1, glyph_maps2, glyph_maps3, glyph_maps4, glyph_maps5, glyph_maps6, glyph_maps7 # noqa: F401,E402  (모티프 등록)


def sheet(names, scale=6, cols=10, path=None):
    from pxlib import contact_sheet
    ims, labs = [], []
    for n in names:
        ims.append(emblem(n, "h"))
        labs.append(n)
    h_sheet = ims
    t_sheet = [emblem(n, "t") for n in names]
    # 앞/뒤 필드 위에 얹어서 비교
    tiles = []
    for a, b in zip(h_sheet, t_sheet):
        t = Image.new("RGBA", (34, 16), (0, 0, 0, 0))
        fa = Image.new("RGBA", (16, 16), PAL[24] + (255,))
        fb = Image.new("RGBA", (16, 16), PAL[12] + (255,))
        fa.alpha_composite(a)
        fb.alpha_composite(b)
        t.alpha_composite(fa, (0, 0))
        t.alpha_composite(fb, (18, 0))
        tiles.append(t)
    sh = contact_sheet(tiles, labs, scale=scale, cols=cols, bg=PAL[2] + (255,))
    if path:
        os.makedirs(os.path.dirname(path), exist_ok=True)
        sh.save(path)
    return sh


if __name__ == "__main__":
    root = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
    names = sorted(MOTIFS)
    print(len(names), "motifs")
    per = 14
    for i in range(0, len(names), per):
        sheet(names[i:i + per], scale=7, cols=7, path=os.path.join(root, "out", "art", "glyphs_sheet%d.png" % (i // per + 1)))
