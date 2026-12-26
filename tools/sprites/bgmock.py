"""전투 레이아웃 합성 미리보기 — 배경 위에 적 슬롯·플레이어·테이블 코인·손패·HUD 를 올려 가독성을 본다.

    python3 tools/sprites/bgmock.py act1 act2 ...   # 또는 all
→ out/art/bg_<slug>_mock.png  (×2 확대, 1280×720; 위: 사이클 t=0, 아래 줄에 t=1.5초 크롭은 없음)
자리표시자 형태는 ART_BIBLE §4.4·§5.4 의 좌표를 따른다(실제 에셋 아님, 색은 trip32).
"""
import os
import sys
import numpy as np
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, "bg"))
import bglib as B  # noqa: E402
import cyclepreview as CP  # noqa: E402

P = B.PAL
ASSETS = os.path.join(B.ROOT, "assets")


def real(path):
    """다른 에이전트가 만든 실제 에셋(P 모드 PNG)을 RGBA 로. 없으면 None."""
    p = os.path.join(ASSETS, path)
    if not os.path.exists(p):
        return None
    return Image.open(p).convert("RGBA")


def paste_real(img, spr, x, y):
    if spr is not None:
        img.paste(spr, (int(x), int(y)), spr)


BATTLE_SETS = ("act1", "act2", "act3", "final")


def c(i):
    return tuple(P[i])


def blob(d, cx, base, w, h, body, shade, hi, eyes=2):
    """적 자리표시자: 돔형 몸 + 눈."""
    d.ellipse([cx - w // 2 - 1, base - h - 1, cx + w // 2 + 1, base + 1], fill=c(6))
    d.ellipse([cx - w // 2, base - h, cx + w // 2, base], fill=c(shade))
    d.ellipse([cx - w // 2, base - h, cx + w // 2 - 4, base - 4], fill=c(body))
    d.ellipse([cx - w // 4, base - h + 6, cx - w // 4 + 7, base - h + 13], fill=c(hi))
    for k in range(eyes):
        ex = cx - 14 + k * 16
        d.ellipse([ex, base - h * 0.66, ex + 10, base - h * 0.66 + 11], fill=c(31), outline=c(6))
        d.rectangle([ex + 2, base - h * 0.66 + 4, ex + 5, base - h * 0.66 + 8], fill=c(6))


_BODY = None


def coin(d, cx, cy, warm=True, r=16):
    global _BODY
    if _BODY is None:
        _BODY = real("coins/coin_body.png") or False
    if _BODY:
        k = 0 if warm else 6
        spr = _BODY.crop((k * 32, 0, k * 32 + 32, 32))
        d._image.paste(spr, (cx - 16, cy - 16), spr)
        return
    rim, field, hi = (27, 24, 28) if warm else (13, 12, 14)
    d.ellipse([cx - r, cy - r, cx + r - 1, cy + r - 1], fill=c(5 if warm else 4))
    d.ellipse([cx - r + 1, cy - r + 1, cx + r - 2, cy + r - 2], fill=c(rim))
    d.ellipse([cx - r + 4, cy - r + 4, cx + r - 5, cy + r - 5], fill=c(field))
    d.ellipse([cx - 4, cy - 4, cx + 3, cy + 3], fill=c(hi))


def panel(d, x0, y0, x1, y1):
    d.rectangle([x0, y0, x1, y1], fill=c(1), outline=c(3))
    d.rectangle([x0 + 1, y0 + 1, x1 - 1, y1 - 1], outline=c(19))


def text(d, x, y, n, col=31):
    d.rectangle([x, y, x + n * 4, y + 5], fill=c(col))


def overlay(img):
    d = ImageDraw.Draw(img)
    # 그림자
    for cx in (96, 392, 488, 584):
        d.ellipse([cx - 28, 232, cx + 28, 240], fill=c(0))
    # 플레이어(왼쪽, 오른쪽 바라봄) / 적 3마리
    blob(d, 96, 236, 52, 56, 20, 4, 21)
    blob(d, 392, 236, 50, 52, 9, 7, 10, 2)
    blob(d, 488, 236, 48, 54, 17, 15, 18, 2)
    blob(d, 584, 236, 50, 56, 13, 11, 14, 3)
    # 의도 아이콘 + 체력바
    for cx in (392, 488, 584):
        d.ellipse([cx - 8, 150, cx + 8, 166], fill=c(2), outline=c(3))
        d.rectangle([cx - 3, 154, cx + 3, 162], fill=c(23))
        d.rectangle([cx - 24, 246, cx + 24, 250], fill=c(0))
        d.rectangle([cx - 23, 247, cx + 8, 249], fill=c(17))
    d.rectangle([72, 246, 120, 250], fill=c(0))
    d.rectangle([73, 247, 110, 249], fill=c(17))
    # 테이블 코인(2줄×5칸, 7개)
    for k, (row, warm) in enumerate([(0, 1), (0, 0), (0, 1), (0, 1), (1, 0), (1, 1), (1, 0)]):
        col = k if row == 0 else k - 4 + 1
        cx = 184 + 36 * (k % 5)
        cy = 168 if k < 5 else 204
        coin(d, cx, cy, warm == 1)
    # 손패 8장
    for k in range(8):
        coin(d, 180 + 40 * k + 20, 312, k % 2 == 0)
    # HUD
    panel(d, 0, 0, 639, 25)
    text(d, 8, 9, 12, 31)
    d.rectangle([90, 8, 150, 16], fill=c(0))
    d.rectangle([91, 9, 130, 15], fill=c(23))
    text(d, 170, 9, 5, 27)
    for k in range(7):
        d.rectangle([260 + k * 26, 3, 260 + k * 26 + 23, 22], fill=c(2), outline=c(19))
    # 트립 게이지(좌측), 종료 버튼, 정보 패널
    panel(d, 6, 262, 20, 350)
    d.rectangle([9, 300, 17, 347], fill=c(9))
    panel(d, 548, 296, 628, 342)
    text(d, 566, 316, 10, 27)
    panel(d, 6, 32, 120, 56)
    text(d, 12, 40, 14, 30)
    return img


def overlay_title(img):
    d = ImageDraw.Draw(img)
    lg = real("logo/logo_main.png")
    if lg is not None:
        paste_real(img, lg, 160, 0)
    for k in range(8 if lg is None else 0):
        x0 = 168 + k * 38
        for j, col in enumerate((9, 24, 27, 17, 13, 20)):
            d.rectangle([x0 + j * 6, 24 + (k % 2) * 3, x0 + j * 6 + 5, 78 + (k % 2) * 3], fill=c(col))
        d.rectangle([x0 - 1, 22 + (k % 2) * 3, x0 + 36, 24 + (k % 2) * 3], fill=c(6))
    d.rectangle([248, 96, 392, 112], fill=c(0))
    text(d, 262, 101, 26, 31)
    # 메뉴 6개
    for k, lab in enumerate((10, 8, 12, 6, 6, 8)):
        y = 150 + k * 22
        d.rectangle([250, y, 390, y + 18], fill=c(1), outline=c(19))
        text(d, 262, y + 6, lab, 31 if k == 0 else 30)
    text(d, 8, 346, 10, 29)
    return img


def overlay_map(img):
    d = ImageDraw.Draw(img)
    panel(d, 0, 0, 639, 25)
    text(d, 8, 9, 12, 31)
    import random
    rnd = random.Random(7)
    nodes = []
    cols = (250, 320, 390)
    for f in range(10):
        row = []
        for ci in sorted(rnd.sample(range(3), rnd.randint(1, 3))):
            row.append((cols[ci] + rnd.randint(-6, 6), 330 - f * 29))
        nodes.append(row)
    for f in range(9):
        for (x, y) in nodes[f]:
            for (x2, y2) in rnd.sample(nodes[f + 1], min(len(nodes[f + 1]), 2)):
                d.line([x, y, x2, y2], fill=c(30), width=1)
    for f, row in enumerate(nodes):
        for (x, y) in row:
            d.ellipse([x - 9, y - 9, x + 9, y + 9], fill=c(3), outline=c(6))
            d.rectangle([x - 3, y - 3, x + 3, y + 3], fill=c((24, 27, 13, 17)[f % 4]))
    d.ellipse([y_ := 311, 321, 329, 339], outline=c(27))
    panel(d, 6, 32, 120, 56)
    return img


def overlay_shop(img):
    d = ImageDraw.Draw(img)
    panel(d, 0, 0, 639, 25)
    text(d, 8, 9, 12, 31)
    text(d, 250, 40, 12, 31)
    for k in range(5):
        x = 112 + k * 84
        d.rectangle([x, 96, x + 47, 159], fill=c(1), outline=c(19))
        d.ellipse([x + 8, 104, x + 39, 135], fill=c(24 if k % 2 == 0 else 12), outline=c(27 if k % 2 == 0 else 13))
        text(d, x + 6, 142, 8, 31)
        d.rectangle([x + 8, 164, x + 39, 178], fill=c(1), outline=c(26))
        text(d, x + 14, 169, 5, 27)
    panel(d, 150, 200, 490, 250)
    text(d, 162, 212, 30, 31)
    text(d, 162, 226, 22, 30)
    d.rectangle([548, 296, 628, 322], fill=c(1), outline=c(19))
    text(d, 566, 306, 8, 31)
    return img


def overlay_rest(img):
    d = ImageDraw.Draw(img)
    panel(d, 0, 0, 639, 25)
    text(d, 8, 9, 12, 31)
    d.rectangle([226, 36, 417, 227], fill=c(2), outline=c(26))
    d.rectangle([232, 42, 411, 221], fill=c(3))
    panel(d, 150, 240, 490, 270)
    text(d, 162, 252, 34, 31)
    for k in range(2):
        d.rectangle([180 + k * 160, 284, 300 + k * 160, 306], fill=c(1), outline=c(19))
        text(d, 214 + k * 160, 291, 8, 31)
    return img


def mock(slug, t=0.0, scale=2, with_ui=True):
    meta, layers = CP.load(slug)
    arr = CP.render(meta, layers, t)
    img = Image.fromarray(B.to_rgb(arr)).convert("RGB")
    if with_ui:
        if slug in BATTLE_SETS:
            overlay(img)
        elif slug == "title":
            overlay_title(img)
        elif slug.startswith("map_"):
            overlay_map(img)
        elif slug == "booth":
            overlay_shop(img)
        elif slug == "lounge":
            overlay_rest(img)
    if scale > 1:
        img = img.resize((img.width * scale, img.height * scale), Image.NEAREST)
    return img


def main(slugs):
    os.makedirs(CP.OUT, exist_ok=True)
    for s in slugs:
        im = mock(s)
        p = os.path.join(CP.OUT, "bg_%s_mock.png" % s)
        im.save(p)
        print(p)


if __name__ == "__main__":
    a = sys.argv[1:] or ["all"]
    main(CP.list_slugs() if a == ["all"] else a)
