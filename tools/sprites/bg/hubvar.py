"""UIQ2 허브·메타 배경 bg_hub — 타이틀 장면(bg_title, pixelcore 확장 팔레트)의 팔레트 항목만 색상 회전한 변형. 인덱스 데이터·투명도·루프 시트 좌표는 그대로라
애니메이션·조명이 같고, 보라 → 회청(mauve·steel, 허브 주색) · 마젠타 → 라임으로 돈다. 어두운 바탕·무채색·주황 계열은 유지.
    python3 tools/sprites/bg/hubvar.py        (결정론)   타이틀 원본은 건드리지 않는다.
"""
import colorsys
import json
import os

from PIL import Image

import bglib as B

BGDIR = os.path.join(B.ROOT, "assets", "bg")


def convert(rgb):
    r, g, b = [c / 255.0 for c in rgb]
    h, s, v = colorsys.rgb_to_hsv(r, g, b)
    deg = h * 360.0
    if s < 0.14 or v < 0.16:
        return rgb                         # 무채색·아주 어두운 바탕은 그대로
    if 235 <= deg < 300:                   # 보라·인디고 → 회청(mauve 톤)
        deg = 205 + (deg - 235) * (20.0 / 65.0)
        s *= 0.5
        v *= 0.92
    elif 300 <= deg < 352:                 # 마젠타·분홍 → 라임
        deg = 78 + (deg - 300) * (28.0 / 52.0)
        s *= 0.88
    elif deg >= 352 or deg < 14:           # 붉은 분홍 → 호박
        deg = 36
    r, g, b = colorsys.hsv_to_rgb((deg % 360.0) / 360.0, min(1.0, s), v)
    return (round(r * 255), round(g * 255), round(b * 255))


def recolor_png(src, dst):
    im = Image.open(src)
    assert im.mode == "P", src
    pal = im.getpalette()
    n = len(pal) // 3
    out = []
    for i in range(n):
        out += list(convert(tuple(pal[3 * i:3 * i + 3])))
    im.putpalette(out)
    kw = {"optimize": True}
    if "transparency" in im.info:
        kw["transparency"] = im.info["transparency"]
    im.save(dst, **kw)


def main():
    for part in ("far", "mid", "loop"):
        recolor_png(os.path.join(BGDIR, "bg_title_%s.png" % part), os.path.join(BGDIR, "bg_hub_%s.png" % part))
    meta = json.load(open(os.path.join(BGDIR, "bg_title.json"), encoding="utf-8"))
    meta["id"] = "bg_hub"
    meta["title"] = "허브·메타 — bg_title 의 색상 회전 변형(UIQ2: 보라 → 청록, 마젠타 → 라임)"
    meta["layers"] = [dict(l, file=l["file"].replace("bg_title_", "bg_hub_")) for l in meta["layers"]]
    meta["loop"] = "bg_hub_loop"
    meta["source"] = "tools/sprites/bg/hubvar.py (bg_title 팔레트 색상 회전)"
    json.dump(meta, open(os.path.join(BGDIR, "bg_hub.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    lm = json.load(open(os.path.join(BGDIR, "bg_title_loop.json"), encoding="utf-8"))
    lm["id"] = "bg_hub_loop"
    lm["title"] = "허브 far 루프 시트(bg_title_loop 의 색상 회전)"
    json.dump(lm, open(os.path.join(BGDIR, "bg_hub_loop.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print("bg_hub written")


if __name__ == "__main__":
    main()
