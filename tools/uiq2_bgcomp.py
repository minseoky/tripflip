"""UIQ2: 배경 에셋 합성(far→mid→near, 게임 dim 흉내) PNG 를 out/uiq2/comp/<slug>.png 로 쓴다 — uiq0_palette.mjs 가 읽는다(스프라이트·크롬 없이 배경만 잰 비율).
usage: python3 tools/uiq2_bgcomp.py [outdir] slug[:dim] ...   보스 변형은 막 기본 세트의 mid/near 를 얹는다(slug 이 act1_boss 처럼 _boss 로 끝나면 자동)."""
import os
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "sprites", "bg"))
import bglib as B  # noqa: E402

BOSS_BASE = {"act1_boss": "act1", "act2_boss": "act2", "act3_boss": "act3", "act4_boss": "final"}


def layer_rgb(slug, ly):
    p = "assets/bg/bg_%s_%s.png" % (slug, ly)
    if not os.path.exists(p):
        return None
    im = Image.open(p)
    rgba = np.array(im.convert("RGBA"))
    return rgba


def compose(slug, dim):
    base = BOSS_BASE.get(slug, slug)
    out = None
    for ly in ("far", "mid", "near"):
        rgba = layer_rgb(slug if ly == "far" else base, ly)
        if rgba is None:
            continue
        if out is None:
            out = rgba[..., :3].copy()
        else:
            m = rgba[..., 3] > 0
            out[m] = rgba[..., :3][m]
    if dim:
        out = (out.astype(np.float32) * (1 - dim) + np.array([5, 3, 15], dtype=np.float32) * dim).astype(np.uint8)
    return out


def main():
    args = sys.argv[1:]
    outdir = "out/uiq2/comp"
    if args and "/" in args[0]:
        outdir = args.pop(0)
    os.makedirs(outdir, exist_ok=True)
    for spec in args:
        slug, _, d = spec.partition(":")
        img = compose(slug, float(d) if d else 0.0)
        path = os.path.join(outdir, slug + ".png")
        Image.fromarray(img, "RGB").save(path)
        print(path)


if __name__ == "__main__":
    main()
