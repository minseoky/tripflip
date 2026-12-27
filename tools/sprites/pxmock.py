"""PX3 비교 합성 — 타이틀·맵·상점·휴식 화면 레이아웃 위에 배경을 올려 기존/새 배경을 나란히 본다.

    python3 tools/sprites/pxmock.py <slug> [--new DIR] [--old DIR]     (slug: title map_act1 … booth lounge)
→ out/px/compare_<slug>.png  (2×2: 위 = 배경만 기존|새, 아래 = 화면 목업 기존|새)
UI 자리표시자는 src/client/scenes/*.js 의 좌표를 따른다(실제 에셋: 로고·종족 스프라이트는 진짜).
"""
import os
import sys
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
A = os.path.join(ROOT, "assets")
DIM = {"title": 0, "map": 0.25, "booth": 0.3, "lounge": 0.35}


def load_bg(slug, d):
    im = None
    for layer in ("far", "mid", "near"):
        p = os.path.join(d, "bg_%s_%s.png" % (slug, layer))
        if not os.path.exists(p):
            continue
        l = Image.open(p).convert("RGBA")
        im = l if im is None else Image.alpha_composite(im, l)
    return im


def dim(im, a):
    if not a:
        return im
    o = Image.new("RGBA", im.size, (5, 3, 15, int(255 * a)))
    return Image.alpha_composite(im, o)


def panel(d, box, fill=(18, 10, 42, 238), edge=(122, 79, 224, 255)):
    d.rectangle(box, fill=fill, outline=edge)


def real(path):
    p = os.path.join(A, path)
    return Image.open(p).convert("RGBA") if os.path.exists(p) else None


def mock_title(bg):
    im = bg.copy()
    d = ImageDraw.Draw(im)
    logo = real("logo/logo_main.png")
    sub = real("logo/logo_sub.png")
    if logo:
        im.alpha_composite(logo, (160, 26))
    if sub:
        im.alpha_composite(sub, (209, 128))
    panel(d, (240, 180, 399, 209), (122, 79, 224, 255), (207, 181, 255, 255))
    for i in range(4):
        panel(d, (151 + i * 86, 222, 151 + i * 86 + 79, 247), (92, 60, 190, 255), (166, 115, 255, 255))
    for nm, x, flip in (("species/species_glim.png", 14, False), ("species/species_zizi.png", 498, True)):
        s = real(nm)
        if s:
            s = s.crop((0, 0, 64, 64)).resize((128, 128), Image.NEAREST)
            if flip:
                s = s.transpose(Image.FLIP_LEFT_RIGHT)
            im.alpha_composite(s, (x, 212))
    return im


def mock_map(bg):
    im = bg.copy()
    d = ImageDraw.Draw(im)
    panel(d, (0, 0, 639, 44))
    panel(d, (8, 52, 191, 105))
    panel(d, (8, 112, 191, 218))
    panel(d, (8, 226, 191, 340))
    panel(d, (441, 52, 631, 340))
    import random
    r = random.Random(3)
    for row in range(10):
        for c in range(3):
            x, y = 232 + c * 82 + r.randint(-10, 10), 320 - row * 28
            d.ellipse((x - 8, y - 8, x + 8, y + 8), fill=(110, 108, 140, 255), outline=(40, 30, 70, 255))
    return im


def mock_booth(bg):
    im = bg.copy()
    d = ImageDraw.Draw(im)
    panel(d, (0, 0, 639, 44))
    panel(d, (8, 52, 150, 150))
    panel(d, (168, 48, 520, 160))
    panel(d, (528, 48, 631, 160))
    panel(d, (168, 166, 631, 232))
    panel(d, (168, 240, 520, 340))
    panel(d, (528, 310, 631, 350))
    panel(d, (8, 280, 150, 350))
    return im


def mock_lounge(bg):
    im = bg.copy()
    d = ImageDraw.Draw(im)
    panel(d, (0, 0, 639, 44))
    d.rectangle((0, 256, 639, 359), fill=(18, 10, 42, 235))
    for i in range(3):
        panel(d, (28 + i * 198, 262, 28 + i * 198 + 188, 322))
    d.rectangle((296, 106, 338, 236), fill=(255, 79, 216, 255))   # 촛불 대체
    return im


def main():
    slug = sys.argv[1]
    new = os.path.join(A, "bg")
    old = os.path.join(A, "bg_legacy")
    args = sys.argv[2:]
    for i, a in enumerate(args):
        if a == "--new":
            new = args[i + 1]
        if a == "--old":
            old = args[i + 1]
    kind = "title" if slug == "title" else "map" if slug.startswith("map") else slug
    fn = {"title": mock_title, "map": mock_map, "booth": mock_booth, "lounge": mock_lounge}[kind]
    bo, bn = load_bg(slug, old), load_bg(slug, new)
    out = Image.new("RGBA", (1280, 720))
    for k, bg in enumerate((bo, bn)):
        out.paste(bg, (k * 640, 0))
        m = fn(dim(bg, DIM[kind]))
        out.paste(m, (k * 640, 360))
    os.makedirs(os.path.join(ROOT, "out", "px"), exist_ok=True)
    p = os.path.join(ROOT, "out", "px", "compare_%s.png" % slug)
    out.convert("RGB").save(p)
    print(p)


if __name__ == "__main__":
    main()
