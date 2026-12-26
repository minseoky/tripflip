#!/usr/bin/env python3
"""코인 주변 UI·이펙트 에셋 (ART_BIBLE §2.4·§5.1·§7.2·§9.3)
 - icon_face_h / icon_face_t / icon_face_e  (12×12: ☀ ☾ ◆ — 형태로 구분)
 - ui_coin_plus (7×7)
 - ui_coin_card_{common,uncommon,rare,curse} (48×64)
 - fx_coin_shadow (32×8 × 8프레임, 높이별)
 - fx_toss_spark / fx_toss_dust / fx_toss_edge / fx_toss_lucky
"""
import json
import math
import os
import sys

from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pxlib  # noqa: E402
from pxlib import PAL, ROOT  # noqa: E402
from glyphcore import NAMES as N  # noqa: E402

RAINBOW = [N[k] for k in ("magenta_3", "orange_3", "yellow_3", "lime_3", "cyan_3", "violet_3")]


class Pix:
    def __init__(self, w, h):
        self.im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        self.px = self.im.load()
        self.w, self.h = w, h

    def set(self, x, y, c):
        x, y = int(x), int(y)
        if 0 <= x < self.w and 0 <= y < self.h and c is not None:
            self.px[x, y] = PAL[c if isinstance(c, int) else N[c]] + (255,)

    def clear(self, x, y):
        if 0 <= x < self.w and 0 <= y < self.h:
            self.px[x, y] = (0, 0, 0, 0)

    def get(self, x, y):
        return self.px[x, y] if 0 <= x < self.w and 0 <= y < self.h else (0, 0, 0, 0)

    def rect(self, x0, y0, x1, y1, c):
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                self.set(x, y, c)

    def line(self, x0, y0, x1, y1, c):
        n = int(math.ceil(max(abs(x1 - x0), abs(y1 - y0), 1)))
        for i in range(n + 1):
            self.set(round(x0 + (x1 - x0) * i / n), round(y0 + (y1 - y0) * i / n), c)

    def ellipse(self, cx, cy, rx, ry, c, fill=True, inner=None):
        for y in range(self.h):
            for x in range(self.w):
                if ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1.0:
                    if inner and ((x - cx) / inner[0]) ** 2 + ((y - cy) / inner[1]) ** 2 <= 1.0:
                        continue
                    self.set(x, y, c)


def rows_img(rows, cmap):
    p = Pix(len(rows[0]), len(rows))
    for y, r in enumerate(rows):
        for x, ch in enumerate(r):
            if ch in cmap:
                p.set(x, y, cmap[ch])
    return p.im


def meta(path, id_, kind, size, frames, **kw):
    d = {"id": id_, "kind": kind, "size": size, "frames": frames}
    d.update(kw)
    with open(path[:-4] + ".json", "w", encoding="utf-8") as f:
        json.dump(d, f, ensure_ascii=False)


def out(sub, id_):
    d = os.path.join(ROOT, "assets", sub)
    os.makedirs(d, exist_ok=True)
    return os.path.join(d, id_ + ".png")


# ------------------------------------------------------------------ 면 아이콘 12×12
def icon_sun():
    p = Pix(12, 12)
    # 중심 원(지름 6) + 8 광선. 광선 yellow_3, 원 yellow_4 + 그림자 orange_3 (≤4색)
    p.ellipse(5.5, 5.5, 3.2, 3.2, "yellow_3")
    for y in range(12):
        for x in range(12):
            if p.get(x, y)[3] and (x < 5.5 and y < 5.5 or (x - 5.5) + (y - 5.5) < -1):
                p.set(x, y, "yellow_4")
    for y in range(12):
        for x in range(12):
            if p.get(x, y)[3] and x > 5.5 and y > 5.5 and (x - 5.5) + (y - 5.5) > 3.0:
                p.set(x, y, "orange_3")
    for (x, y) in ((5, 0), (6, 0), (5, 1), (6, 1), (5, 10), (6, 10), (5, 11), (6, 11),
                   (0, 5), (0, 6), (1, 5), (1, 6), (10, 5), (10, 6), (11, 5), (11, 6),
                   (1, 1), (10, 1), (1, 10), (10, 10), (2, 2), (9, 2), (2, 9), (9, 9)):
        p.set(x, y, "yellow_3")
    return p.im


def icon_moon():
    p = Pix(12, 12)
    for y in range(12):
        for x in range(12):
            a = (x - 5.2) ** 2 + (y - 5.5) ** 2 <= 5.4 ** 2
            b = (x - 8.0) ** 2 + (y - 3.9) ** 2 <= 4.5 ** 2
            if a and not b:
                p.set(x, y, "cyan_3")
    for y in range(12):
        for x in range(12):
            if p.get(x, y)[3]:
                if x < 4 and y < 8:
                    p.set(x, y, "cyan_4")
                elif y > 7 and x > 3 or (x + y > 13 and p.get(x + 1, y + 1)[3] == 0):
                    p.set(x, y, "cyan_2")
    # ☾ 의 점 3개 → 12×12 에서는 별 점 2개(오른쪽)
    p.set(9, 1, "cyan_4"); p.set(10, 8, "cyan_4")
    return p.im


def icon_edge():
    rows = ["....mm....",
            "...mmmm...",
            "..mmmmmm..",
            ".mmmmmmmm.",
            "mmmmmmmmmm",
            "mmmmmmmmmm",
            ".mmmmmmmm.",
            "..mmmmmm..",
            "...mmmm...",
            "....mm...."]
    p = Pix(12, 12)
    bands = [N["magenta_3"], N["orange_3"], N["yellow_3"], N["lime_3"], N["cyan_3"], N["violet_3"]]
    for y, r in enumerate(rows):
        for x, ch in enumerate(r):
            if ch == "m":
                # 대각선 무지개(왼위→오른아래): 형태는 ◆, 색은 6색
                p.set(x + 1, y + 1, bands[((x + y) // 3) % 6])
    p.set(3, 3, "white"); p.set(4, 3, "white"); p.set(3, 4, "white")
    return p.im


# ------------------------------------------------------------------ + 배지 7×7
def coin_plus():
    rows = ["..sYY..".replace("s", "Y"),
            "..YYY..",
            "YYYYYYY",
            "YYYYYYY",
            "YYYYYYY",
            "..YYY..",
            "..YYY.."]
    p = Pix(7, 7)
    for y, r in enumerate(rows):
        for x, ch in enumerate(r):
            if ch == "Y":
                p.set(x, y, "yellow_3")
    # 하이라이트(좌상) / 그림자(우하)
    for (x, y) in ((2, 0), (3, 0), (0, 2), (0, 3), (2, 2)):
        p.set(x, y, "yellow_4")
    for (x, y) in ((4, 6), (3, 6), (6, 4), (6, 3), (4, 4), (4, 5), (5, 4)):
        p.set(x, y, "orange_3")
    return p.im


# ------------------------------------------------------------------ 코인 카드 프레임 48×64
RARITY = {"common": "mauve_2", "uncommon": "cyan_3", "rare": "yellow_3", "curse": "magenta_2"}


def _rr_mask(w, h, r):
    """둥근 사각형 마스크(r=4). 정수 계단 모서리."""
    m = [[True] * w for _ in range(h)]
    for y in range(h):
        for x in range(w):
            for (cx, cy) in ((r - 0.5, r - 0.5), (w - r - 0.5, r - 0.5), (r - 0.5, h - r - 0.5), (w - r - 0.5, h - r - 0.5)):
                if (x < r and cx == r - 0.5 or x > w - r - 1 and cx != r - 0.5) and (y < r and cy == r - 0.5 or y > h - r - 1 and cy != r - 0.5):
                    if (x - cx) ** 2 + (y - cy) ** 2 > (r - 0.1) ** 2:
                        m[y][x] = False
    return m


def coin_card(rarity):
    W, H = 48, 64
    p = Pix(W, H)
    m = _rr_mask(W, H, 4)
    col = RARITY[rarity]
    inside = lambda x, y: 0 <= x < W and 0 <= y < H and m[y][x]
    # 바탕 midnight, 외곽 1px 희귀도색, 안쪽 1px indigo
    for y in range(H):
        for x in range(W):
            if not m[y][x]:
                continue
            edge1 = not (inside(x - 1, y) and inside(x + 1, y) and inside(x, y - 1) and inside(x, y + 1))
            if edge1:
                p.set(x, y, col)
            else:
                p.set(x, y, "midnight")
    for y in range(H):
        for x in range(W):
            if m[y][x] and p.get(x, y) == PAL[N["midnight"]] + (255,):
                if any(p.get(x + dx, y + dy) == PAL[N[col]] + (255,) for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                    p.set(x, y, "indigo")
    if rarity == "curse":      # 점선 테두리: 2-2 간격으로 바깥줄을 비움
        for y in range(H):
            for x in range(W):
                if p.get(x, y) == PAL[N[col]] + (255,) and ((x + y) // 2) % 2 == 1:
                    p.set(x, y, "indigo")
    # 코인 받침(32×32 + 여백): 원형 indigo + deep_purple 링
    p.ellipse(23.5, 19.5, 17.4, 17.4, "indigo")
    p.ellipse(23.5, 19.5, 17.4, 17.4, "deep_purple", inner=(16.4, 16.4))
    # 이름 띠 (4,40)-(44,48)
    p.rect(4, 40, 43, 47, "indigo")
    p.rect(4, 40, 43, 40, "deep_purple")
    # 효과 칸 두 개 (4,50)-(44,60): 왼쪽 따뜻(plum) / 오른쪽 차가움(ultra_dark)
    p.rect(4, 50, 23, 59, "plum")
    p.rect(24, 50, 43, 59, "ultra_dark")
    # 칸 윗선(어둡게) — 왼쪽/오른쪽 각각
    p.rect(4, 50, 23, 50, "ink_purple"); p.rect(24, 50, 43, 50, "ink_purple")
    # 희귀도 보석 4×4(우상단)
    for (x, y) in ((41, 4), (40, 5), (41, 5), (42, 5), (41, 6)):
        p.set(x, y, col)
    p.set(41, 5, "white") if rarity != "common" else p.set(41, 5, "mauve_1")
    if rarity == "rare":     # 모서리 스터드
        for (x, y) in ((4, 4), (43, 61), (4, 61)):
            p.set(x, y, "yellow_3")
    if rarity == "uncommon":
        for (x, y) in ((4, 61), (43, 61)):
            p.set(x, y, "cyan_3")
    # 좌상단 하이라이트 점 2px
    p.set(4, 5, "deep_purple"); p.set(5, 4, "deep_purple")
    return p.im


# ------------------------------------------------------------------ 그림자
SHADOW_H = [0, 10, 21, 31, 41, 52, 62, 72]


def shadow_frame(h):
    t = min(1.0, h / 72.0)
    w = round(28 - 12 * t)
    hh = round(6 - 3 * t)
    p = Pix(32, 8)
    p.ellipse(15.5, 3.5, w / 2.0, hh / 2.0 + 0.25, "void")
    return p.im


# ------------------------------------------------------------------ 토스 이펙트
def fx_spark():
    """6프레임 8×8: 4갈래 반짝이 퍼지며 사라짐 (yellow_3 → yellow_4 → white)."""
    fr = []
    cols = ["yellow_3", "yellow_4", "white", "yellow_4", "yellow_3", "orange_3"]
    sizes = [1, 2, 3, 3, 2, 1]
    for i in range(6):
        p = Pix(8, 8)
        c = cols[i]
        r = sizes[i]
        gap = 0 if i < 3 else i - 2
        for d in range(1, r + 1):
            for (dx, dy) in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                if d + gap <= 3:
                    p.set(4 + dx * (d + gap) - (1 if dx < 0 else 0), 4 + dy * (d + gap) - (1 if dy < 0 else 0), c)
        if i < 4:
            p.rect(3, 3, 4, 4, "white" if i in (1, 2) else "yellow_3")
        fr.append(p.im)
    return fr


def fx_dust():
    """6프레임 24×12: 착지 먼지 — 양쪽으로 퍼지는 동그란 먼지 덩이."""
    fr = []
    for i in range(6):
        p = Pix(24, 12)
        spread = 2 + i * 1.8
        rad = [1.3, 1.9, 2.3, 2.2, 1.7, 1.1][i]
        yb = 9.5 - i * 0.55
        for s in (-1, 1):
            cx = 11.5 + s * spread
            col = "mauve_2" if i < 4 else "mauve_1"
            p.ellipse(cx, yb, rad + 0.2, rad, col)
            if i < 3:
                p.ellipse(cx - s * 2.4, yb + 0.4, max(rad - 0.9, 0.6), max(rad - 0.9, 0.6), "mauve_1")
        if i < 2:
            p.rect(11, 9, 12, 10, "mauve_2")
        fr.append(p.im)
    return fr


def fx_edge():
    """8프레임 48×48: 에지 결과 폭죽 — 무지개 6색 불꽃이 방사형으로 퍼지며 중력으로 처짐."""
    fr = []
    n = 12
    for i in range(8):
        p = Pix(48, 48)
        t = i / 7
        for k in range(n):
            a = 2 * math.pi * k / n + 0.26
            col = RAINBOW[k % 6]
            r0 = 3 + t * 15
            r1 = r0 + max(1.0, 7 - i * 0.9)
            sag = t * t * 8
            x0, y0 = 24 + r0 * math.cos(a), 24 + r0 * math.sin(a) + sag
            x1, y1 = 24 + r1 * math.cos(a), 24 + r1 * math.sin(a) + sag
            if i < 6:
                p.line(x0, y0, x1, y1, col)
            else:
                p.set(x1, y1, col)
            if i in (2, 3, 4):
                p.set(x1 + math.cos(a) * 2, y1 + math.sin(a) * 2, "white" if i == 2 else col)
        if i < 3:
            r = 2 + i * 3
            p.ellipse(23.5, 23.5, r, r, "yellow_4" if i == 0 else "white", inner=(r - 1.2, r - 1.2) if i else None)
        fr.append(p.im)
    return fr


def fx_lucky():
    """6프레임 16×16: 행운 반짝 — 4갈래 별이 커졌다 작아지며 위로 뜨는 작은 별 2개."""
    fr = []
    arm = [1, 3, 5, 6, 4, 2]
    for i in range(6):
        p = Pix(16, 16)
        a = arm[i]
        c = 7
        for d in range(-a, a + 1):
            col = "yellow_3" if abs(d) > 1 else "yellow_4"
            p.set(c + d, c, col)
            p.set(c, c + d, col)
        if a >= 3:
            for (dx, dy) in ((1, 1), (-1, 1), (1, -1), (-1, -1)):
                p.set(c + dx, c + dy, "yellow_4")
        p.set(c, c, "white"); p.set(c + 1, c, "white") if a >= 4 else None
        for (sx, sy, t0) in ((12, 12, 1), (3, 12, 3)):
            if i >= t0:
                yy = sy - (i - t0)
                p.set(sx, yy, "yellow_3")
                if (i - t0) % 2 == 0:
                    p.set(sx - 1, yy, "yellow_4"); p.set(sx + 1, yy, "yellow_4"); p.set(sx, yy - 1, "yellow_4"); p.set(sx, yy + 1, "yellow_4")
        fr.append(p.im)
    return fr


def strip(frames):
    w, h = frames[0].size
    sh = Image.new("RGBA", (w * len(frames), h), (0, 0, 0, 0))
    for i, f in enumerate(frames):
        sh.alpha_composite(f, (i * w, 0))
    return sh


def build():
    made = {}
    for key, im in (("h", icon_sun()), ("t", icon_moon()), ("e", icon_edge())):
        id_ = "icon_face_" + key
        pxlib.save(im, out("icons", id_)); meta(out("icons", id_), id_, "icon", [12, 12], 1)
        made[id_] = im
    im = coin_plus()
    pxlib.save(im, out("ui", "ui_coin_plus")); meta(out("ui", "ui_coin_plus"), "ui_coin_plus", "ui", [7, 7], 1)
    made["ui_coin_plus"] = im
    for r in RARITY:
        id_ = "ui_coin_card_" + r
        im = coin_card(r)
        pxlib.save(im, out("ui", id_)); meta(out("ui", id_), id_, "ui", [48, 64], 1, rarity=r)
        made[id_] = im
    sh = strip([shadow_frame(h) for h in SHADOW_H])
    pxlib.save(sh, out("fx", "fx_coin_shadow"))
    meta(out("fx", "fx_coin_shadow"), "fx_coin_shadow", "fx", [32, 8], 8, w=32, h=8, ticks=0, heights=SHADOW_H)
    made["fx_coin_shadow"] = sh
    for id_, frames, ticks in (("fx_toss_spark", fx_spark(), 2), ("fx_toss_dust", fx_dust(), 3),
                               ("fx_toss_edge", fx_edge(), 3), ("fx_toss_lucky", fx_lucky(), 3)):
        s = strip(frames)
        pxlib.save(s, out("fx", id_))
        meta(out("fx", id_), id_, "fx", list(frames[0].size), len(frames), w=frames[0].width, h=frames[0].height, ticks=ticks)
        made[id_] = s
    return made


if __name__ == "__main__":
    made = build()
    ims = [made[k] for k in ("icon_face_h", "icon_face_t", "icon_face_e", "ui_coin_plus")]
    sh = pxlib.contact_sheet(ims + [made["ui_coin_card_" + r] for r in RARITY], scale=8, cols=8, bg=PAL[2] + (255,),
                             labels=["h", "t", "e", "plus", "common", "uncommon", "rare", "curse"])
    sh.save(os.path.join(ROOT, "out", "art", "coin_ui_sheet.png"))
    fx = [made[k] for k in ("fx_toss_spark", "fx_toss_dust", "fx_toss_edge", "fx_toss_lucky", "fx_coin_shadow")]
    sh2 = pxlib.contact_sheet(fx, scale=3, cols=1, bg=PAL[2] + (255,), labels=["spark", "dust", "edge", "lucky", "shadow"])
    sh2.save(os.path.join(ROOT, "out", "art", "coin_fx_sheet.png"))
    print("ok")
