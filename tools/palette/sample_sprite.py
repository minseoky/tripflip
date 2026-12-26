#!/usr/bin/env python3
"""trip32 가독성 시험: 코드로 그린 외계인 3종 + 코인 앞/뒷면을 배경 램프 위에 ×3 으로 놓아 본다 → out/art/palette_test_sprites.png
(팔레트 조정 라운드용. 정식 스프라이트가 아니다.)"""
import os
import sys

from PIL import Image, ImageDraw

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from make_trip32 import COLORS, IDX, rgb  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
C = {n: rgb(h) for h, n, _ in COLORS}


def alien(ramp, eye_ramp="cyan", w=40, h=40):
    """둥근 몸통 + 큰 눈 2개 + 안테나 2개 + 촉수 3개, 램프 이름으로 칠함(최암=외곽은 ink_purple)."""
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    o = C["ink_purple"]
    shade_name = {"violet": "ultra_dark", "yellow": "orange_1"}.get(ramp, ramp + "_1")
    base, shade, hi = C[ramp + "_2"], C[shade_name], C[ramp + "_3"]
    # 촉수(아래)
    for k, x in enumerate((10, 19, 28)):
        d.rectangle([x - 2, 26, x + 2, 36 - (k % 2) * 3], fill=o)
        d.rectangle([x - 1, 26, x + 1, 35 - (k % 2) * 3], fill=shade)
    # 몸통
    d.ellipse([4, 6, 35, 30], fill=o)
    d.ellipse([5, 7, 34, 29], fill=base)
    d.pieslice([5, 7, 34, 29], 20, 160, fill=shade)
    d.rectangle([5, 18, 34, 29], fill=base)
    d.chord([5, 7, 34, 29], 0, 180, fill=shade)
    d.ellipse([7, 8, 32, 28], fill=base)
    d.arc([7, 8, 32, 28], 200, 340, fill=hi, width=2)
    # 안테나
    for x in (12, 27):
        d.line([x, 7, x, 1], fill=o, width=2)
        d.ellipse([x - 2, 0, x + 2, 4], fill=o)
        d.ellipse([x - 1, 1, x + 1, 3], fill=C["yellow_3"])
    # 눈
    for x in (12, 24):
        d.ellipse([x - 5, 11, x + 5, 23], fill=o)
        d.ellipse([x - 4, 12, x + 4, 22], fill=C["white"])
        pupil = {"violet": "ultra_dark", "yellow": "orange_1"}.get(eye_ramp, eye_ramp + "_1")
        d.ellipse([x - 2, 15, x + 2, 21], fill=C[pupil])
        d.rectangle([x - 1, 16, x, 17], fill=C["white"])
    # 입
    d.line([15, 25, 19, 27, 23, 25], fill=o, width=1)
    return im


def coin(face, r=14):
    """앞면=따뜻(오렌지+노랑 테두리, ☀), 뒷면=차가움(시안+시안 테두리, ☾)."""
    s = r * 2 + 2
    im = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    o = C["plum"] if face == "heads" else C["ultra_dark"]
    rim, body, dark, hi = ((C["yellow_3"], C["orange_3"], C["orange_2"], C["yellow_4"]) if face == "heads"
                           else (C["cyan_3"], C["cyan_2"], C["cyan_1"], C["cyan_4"]))
    d.ellipse([0, 0, s - 1, s - 1], fill=o)
    d.ellipse([1, 1, s - 2, s - 2], fill=rim)
    d.ellipse([3, 3, s - 4, s - 4], fill=body)
    d.pieslice([3, 3, s - 4, s - 4], 200, 340, fill=hi)
    d.ellipse([5, 5, s - 6, s - 6], fill=body)
    cx = cy = s // 2
    if face == "heads":   # ☀: 원 + 8방향 광선
        d.ellipse([cx - 4, cy - 4, cx + 4, cy + 4], fill=dark)
        d.ellipse([cx - 3, cy - 3, cx + 3, cy + 3], fill=hi)
        for dx, dy in ((0, 1), (1, 0), (0, -1), (-1, 0), (1, 1), (1, -1), (-1, 1), (-1, -1)):
            d.line([cx + dx * 6, cy + dy * 6, cx + dx * 9, cy + dy * 9], fill=dark, width=2)
    else:                 # ☾: 초승달 + 점 3개
        d.ellipse([cx - 6, cy - 6, cx + 6, cy + 6], fill=dark)
        d.ellipse([cx - 6, cy - 6, cx + 6, cy + 6], fill=hi)
        d.ellipse([cx - 3, cy - 8, cx + 8, cy + 3], fill=body)
        for px, py in ((cx + 6, cy - 6), (cx + 8, cy - 1), (cx + 4, cy + 7)):
            d.point((px, py), fill=hi)
    return im


def main():
    bgs = ["void", "midnight", "indigo", "deep_purple"]
    K = 3
    cell_w, cell_h = 64 * K, 56 * K
    sheet = Image.new("RGBA", (cell_w * 6, cell_h * len(bgs)), (0, 0, 0, 255))
    sprites = [alien("magenta", "cyan"), alien("cyan", "magenta"), alien("lime", "violet"), alien("violet", "yellow"),
               coin("heads"), coin("tails")]
    for j, b in enumerate(bgs):
        for i, sp in enumerate(sprites):
            x0, y0 = i * cell_w, j * cell_h
            tile = Image.new("RGBA", (cell_w, cell_h), C[b] + (255,))
            d = ImageDraw.Draw(tile)
            # 배경에 네온 패턴 선(사이키델릭 배경 흉내): 가는 동심원
            for rr in range(8, 70, 12):
                d.ellipse([cell_w // 2 - rr * K, cell_h // 2 - rr * K, cell_w // 2 + rr * K, cell_h // 2 + rr * K],
                          outline=C["deep_purple"] if b != "deep_purple" else C["ultra_dark"], width=K)
            up = sp.resize((sp.width * K, sp.height * K), Image.NEAREST)
            tile.alpha_composite(up, ((cell_w - up.width) // 2, (cell_h - up.height) // 2))
            sheet.alpha_composite(tile, (x0, y0))
    out = os.path.join(ROOT, "out", "art", "palette_test_sprites.png")
    sheet.convert("RGB").save(out)
    print(out)


if __name__ == "__main__":
    main()
