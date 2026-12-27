#!/usr/bin/env python3
"""타이틀 로고(A2): 코드로 그리는 사이키델릭 레터링 "TRIPFLIP" (ART_BIBLE §8).
- 글리프는 외부 폰트 없이 도형(캡슐·둥근 사각·링)으로 직접 설계한 36×56 두꺼운 둥근 글자.
- 팔레트 사이클링용 인덱스 설계: 글자 줄무늬 = rainbow 6색(순서대로 순환), 외곽 네온 = glow_core(연한 4색)/glow_halo(진한 4색).
  그 밖의 모든 색(외곽선·그림자·눈·소용돌이·코인·하이라이트)은 순환 그룹과 겹치지 않는 고정 색.
출력: assets/logo/logo_main.png(+json, 확정 시안), logo_small (부제 `logo_sub` 는 AI2 에서 삭제), out/art/logo_options.png(시안 3종 비교)
"""
import json
import math
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from uikit import *  # noqa: F401,F403
import uikit as K  # noqa: E402

RAINBOW = [MAG3, OR3, YE3, LI3, CY3, VI3]        # 9,24,27,17,13,20 (ART_BIBLE cycle.rainbow)
GLOW_CORE = [MAG4, VI4, CY4, LI4]                # 10,21,14,18
GLOW_HALO = [MAG2, VI2, CY2, LI2]                # 8,19,12,16
STATIC_OK = lambda idx: idx not in RAINBOW + GLOW_CORE + GLOW_HALO  # noqa: E731

W, H = 320, 96
GW, GH = 36, 56
ADV = 34


# ── 도형 ──
def _grid(w, h):
    ys, xs = np.mgrid[0:h, 0:w]
    return xs + 0.5, ys + 0.5


def rr(w, h, x0, y0, x1, y1, r):
    xs, ys = _grid(w, h)
    cx = np.clip(xs, x0 + r, x1 - r)
    cy = np.clip(ys, y0 + r, y1 - r)
    return (np.hypot(xs - cx, ys - cy) <= r) & (xs >= x0) & (xs <= x1) & (ys >= y0) & (ys <= y1)


def cap(w, h, x0, y0, x1, y1, r):
    xs, ys = _grid(w, h)
    dx, dy = x1 - x0, y1 - y0
    t = np.clip(((xs - x0) * dx + (ys - y0) * dy) / float(dx * dx + dy * dy or 1), 0, 1)
    return np.hypot(xs - (x0 + t * dx), ys - (y0 + t * dy)) <= r


def disc(w, h, cx, cy, r):
    xs, ys = _grid(w, h)
    return np.hypot(xs - cx, ys - cy) <= r


def glyph(ch):
    """36×56 글리프 → (몸통 마스크, 카운터 마스크 or None)."""
    w, h = GW, GH
    cnt = None
    if ch == "T":
        m = rr(w, h, 1, 2, 35, 13, 5) | rr(w, h, 12, 2, 24, 54, 5.5)
    elif ch in "RP":
        m = rr(w, h, 3, 2, 14, 54, 5) | rr(w, h, 3, 2, 34, 40, 16)
        cnt = rr(w, h, 13, 11.5, 25, 30.5, 5)
        if ch == "R":
            m |= cap(w, h, 19, 36, 30.5, 49.5, 5.2) | rr(w, h, 20, 42, 35, 54, 5)
        m = m | cnt  # 카운터도 몸통 안(채운 뒤 어둡게)
    elif ch == "I":
        m = rr(w, h, 3, 2, 33, 12, 5) | rr(w, h, 3, 44, 33, 54, 5) | rr(w, h, 10, 2, 26, 54, 6)
    elif ch == "F":
        m = rr(w, h, 3, 2, 14, 54, 5) | rr(w, h, 3, 2, 33, 12, 5) | rr(w, h, 3, 24, 28, 34, 5)
    elif ch == "L":
        m = rr(w, h, 3, 2, 14, 54, 5) | rr(w, h, 3, 44, 33, 54, 5)
    return m, cnt


# ── 모티프 ──
def eye(im, cx, cy, iris, iris_hi, look=(-1, 0)):
    """카운터 안 눈알: 흰자 타원 + 홍채 + 동공 + 하이라이트."""
    ys, xs = np.mgrid[0:im.h, 0:im.w]
    sclera = ((xs + 0.5 - cx) / 5.3) ** 2 + ((ys + 0.5 - cy) / 8.2) ** 2 <= 1
    im.fill_mask(sclera, WHITE)
    ic = (cx + look[0] * 1.3, cy + look[1] * 1.3 + 0.5)
    ir = np.hypot(xs + 0.5 - ic[0], ys + 0.5 - ic[1])
    im.fill_mask(sclera & (ir <= 3.6), iris)
    im.fill_mask(sclera & (ir <= 3.6) & (xs + ys >= cx + cy + 2 + ic[0] - cx), iris if False else iris)
    im.fill_mask(sclera & (ir <= 1.8), INK)
    im.set(int(ic[0] - 1.5), int(ic[1] - 2), WHITE)
    im.set(int(ic[0] - 1.5), int(ic[1] - 1), iris_hi)
    # 윗 눈꺼풀 선
    top = sclera & ~K.shift(sclera, 0, 1)
    im.fill_mask(top, MAU2)
    # 홍채 아래쪽 밝은 호
    low = sclera & (ir <= 3.6) & (ir > 2.5) & (ys + 0.5 > ic[1] + 1)
    im.fill_mask(low, iris_hi)


def swirl(im, cx, cy, arms=(MAG2, CY2), bg=INDIGO, mask=None):
    ys, xs = np.mgrid[0:im.h, 0:im.w]
    dx, dy = xs + 0.5 - cx, (ys + 0.5 - cy) * 0.7
    r = np.hypot(dx, dy)
    th = np.arctan2(dy, dx)
    ph = (th / (2 * math.pi) * 1 + r / 4.6) % 1.0
    out = np.full(im.a.shape, bg)
    out[ph < 0.38] = arms[0]
    out[(ph >= 0.5) & (ph < 0.88)] = arms[1]
    im.a[mask] = out[mask]


def coin(im, cx, cy, heads):
    ys, xs = np.mgrid[0:im.h, 0:im.w]
    d = np.hypot(xs + 0.5 - cx, ys + 0.5 - cy)
    im.fill_mask(d <= 6.2, INK)
    if heads:
        rim, fld, hi, sh = YE2, OR2, YE4, OR1
    else:
        rim, fld, hi, sh = CY1, CY2, CY4, CY1
    im.fill_mask(d <= 5.3, rim)
    im.fill_mask(d <= 4.0, fld)
    im.fill_mask((d <= 4.0) & (xs + ys > cx + cy + 2), sh)
    if heads:
        im.fill_mask(d <= 1.6, YE4)
        for (ox, oy) in ((0, -3), (0, 3), (-3, 0), (3, 0)):
            im.set(int(cx + ox - 0.5), int(cy + oy - 0.5), YE4)
    else:
        m = (d <= 3.1) & (np.hypot(xs + 0.5 - cx - 1.3, ys + 0.5 - cy + 0.8) > 2.5)
        im.fill_mask(m, CY4)
    im.set(int(cx - 3.5), int(cy - 3.5), WHITE)


def sparkle(im, x, y, c=WHITE, big=False):
    im.set(x, y, c)
    for d in (1, 2) if big else (1,):
        for (dx, dy) in ((d, 0), (-d, 0), (0, d), (0, -d)):
            im.set(x + dx, y + dy, c)
    if big:
        im.set(x + 3, y, c)
        im.set(x - 3, y, c)
        im.set(x, y + 3, c)
        im.set(x, y - 3, c)


# ── 로고 ──
STYLES = {
    # wave: 'letter' = 글자 단위 위아래 / 'column' = 열 단위 전단(물결) ; stripe: v(세로)·d(대각)·h(가로) ; ext: 압출 단계
    "A": dict(wave="letter", stripe="v", drips=False, ext=(1, 2, 3), name="버블"),
    "B": dict(wave="column", stripe="d", drips=True, ext=(1, 2, 3), name="멜트"),
    "C": dict(wave="letter", stripe="h", drips=False, ext=(1, 2, 3, 4), name="튜브"),
}


def stripe_idx(style, x, y):
    s = STYLES[style]["stripe"]
    k = {"v": x // 4, "d": (x + y) // 4, "h": y // 3}[s]
    return RAINBOW[k % 6]


def build(style="A"):
    st = STYLES[style]
    text = "TRIPFLIP"
    x0 = (W - (ADV * 7 + GW)) // 2
    y0 = 19
    fill = Idx(W, H)          # 글자 채움(순환색 + 고정 하이라이트/그림자)
    counters = []
    bodies = []
    for n, ch in enumerate(text):
        gx = x0 + n * ADV
        m, cnt = glyph(ch)
        dy = 0
        if st["wave"] == "letter":
            dy = int(round(3 * math.sin((gx + GW / 2) / 64 * 2 * math.pi)))
        big = np.zeros((H, W), bool)
        big[y0 + dy:y0 + dy + GH, gx:gx + GW] = m
        cbig = None
        if cnt is not None:
            cbig = np.zeros((H, W), bool)
            cbig[y0 + dy:y0 + dy + GH, gx:gx + GW] = cnt
        bodies.append((ch, big, cbig, gx, y0 + dy))
    allbody = np.zeros((H, W), bool)
    for _, b, _, _, _ in bodies:
        allbody |= b
    # 채움: 줄무늬
    ys, xs = np.mgrid[0:H, 0:W]
    for y, x in zip(*np.nonzero(allbody)):
        fill.a[y, x] = stripe_idx(style, x, y)
    # 베벨: 좌상 하이라이트(WHITE 1px) / 우하 그림자(PLUM 2px) — 순환색 위에 고정색 오버레이
    hi = allbody & (~K.shift(allbody, 0, 1) | ~K.shift(allbody, 1, 0))
    sh = allbody & (~K.shift(allbody, 0, -1) | ~K.shift(allbody, -1, 0) | ~K.shift(allbody, 0, -2) | ~K.shift(allbody, -2, 0))
    # 안쪽 2번째 하이라이트(점선 느낌): 하이라이트 줄 한 칸 안쪽을 4px 간격으로
    fill.fill_mask(sh & ~hi, PLUM)
    fill.fill_mask(hi, WHITE)
    # 카운터와 모티프
    cmask = np.zeros((H, W), bool)
    for ch, b, cb, gx, gy in bodies:
        if cb is None:
            continue
        cmask |= cb
        ring = cb & ~K.erode(cb)
        fill.fill_mask(cb, VOID)
        fill.fill_mask(ring, INK)
        inner = K.erode(cb)
        cx, cy = gx + 19.0, gy + 21.0
        if ch == "R":
            swirl(fill, cx, cy, mask=inner & ~(inner & ~K.erode(inner) & False))
            fill.fill_mask(K.erode(cb) & ~K.erode(K.erode(cb)), INK)
        elif ch == "P":
            n_p = [c for c in "TRIPFLIP"[:"TRIPFLIP".index(ch, 0) + 1]]
            first = gx < x0 + 5 * ADV
            if first:
                eye(fill, cx, cy, CY2, CY4)
            else:
                eye(fill, cx, cy, MAG2, MAG4, look=(1, 0))
    # I 의 코인
    for ch, b, cb, gx, gy in bodies:
        if ch == "I":
            coin(fill, gx + 18, gy + 28, heads=(gx < x0 + 4 * ADV))
    # 몸통(카운터 포함) 확정 + 드립(멜트)
    body = allbody.copy()
    if st["drips"]:
        for (dx0, ln, wd) in ((x0 + 9, 8, 3), (x0 + 70, 6, 3), (x0 + 112, 10, 3), (x0 + 152, 7, 4), (x0 + 196, 9, 3), (x0 + 236, 6, 3), (x0 + 262, 8, 3)):
            cols = [c for c in range(dx0, dx0 + wd)]
            for c in cols:
                col = np.nonzero(body[:, c])[0]
                if not len(col):
                    continue
                yb = col.max()
                for k in range(1, ln + 1):
                    yy = yb + k
                    wd_k = wd if k < ln else wd - 1
                    if c - dx0 < wd_k:
                        fill.a[yy, c] = stripe_idx(style, c, yy)
                        body[yy, c] = True
                    if k == ln and c == dx0 + wd // 2:
                        pass
                # 방울
                if c == dx0 + wd // 2:
                    for (ox, oy) in ((0, ln + 2), (0, ln + 3)):
                        fill.a[yb + oy, c] = stripe_idx(style, c, yb + oy)
                        body[yb + oy, c] = True
    # 열 단위 물결 전단
    if st["wave"] == "column":
        def sheared(a, fillv):
            o = np.full_like(a, fillv)
            for x in range(W):
                dy = int(round(3 * math.sin(x / 64 * 2 * math.pi)))
                o[:, x] = np.roll(a[:, x], dy)
            return o
        fill.a = sheared(fill.a, -1)
        body = sheared(body, False)
        cmask = sheared(cmask, False)
    # 외곽선 2px(8방향 1회 + 4방향 1회로 둥글게), 압출, 네온 글로우
    o1 = K.dilate(body, True) & ~body
    o2 = K.dilate(body | o1, False) & ~(body | o1)
    sil = body | o1 | o2
    out = Idx(W, H)
    # 글로우: 압출 포함 실루엣 확장
    ext = st["ext"]
    ext_mask = np.zeros_like(sil)
    for d in ext:
        ext_mask |= K.shift(sil, d, d)
    full = sil | ext_mask
    g1 = K.dilate(full, False) & ~full
    g2 = K.dilate(full | g1, False) & ~(full | g1)
    g3 = K.dilate(full | g1 | g2, False) & ~(full | g1 | g2)
    for y, x in zip(*np.nonzero(g2)):
        out.a[y, x] = GLOW_HALO[((x + y) // 8) % 4]
    for y, x in zip(*np.nonzero(g1)):
        out.a[y, x] = GLOW_CORE[((x + y) // 8) % 4]
    # 압출(먼 것부터)
    shade = {1: ULTRA, 2: PLUM, 3: INK, 4: VOID}
    for d in sorted(ext, reverse=True):
        out.fill_mask(K.shift(sil, d, d) & ~sil, shade[d] if len(ext) > 3 else {1: ULTRA, 2: INK, 3: VOID}[d])
    out.fill_mask(o1 | o2, INK)
    m = fill.a >= 0
    out.a[m & body] = fill.a[m & body]
    # 반짝이(글로우 영역 밖 고정 위치)
    for (x, y, big) in ((12, 22, True), (306, 28, False), (160, 11, False), (292, 80, True), (26, 74, False), (118, 82, False)):
        if out.a[y, x] < 0 or True:
            sparkle(out, x, y, WHITE if big else CY4, big)
    return out


def meta_logo(aid, w, h, **kw):
    return dict(cycle={"rainbow": RAINBOW, "glow_core": GLOW_CORE, "glow_halo": GLOW_HALO},
                cycle_fps=6, cycle_note="LUT[list[i]] = list[(i+phase)%n] 로 순환. 정지(reduceFx)는 phase 0", **kw)


def options():
    ims = []
    for k in "ABC":
        ims.append(build(k))
    return ims


def preview(ims, path, labels=None):
    pad = 8
    sc = 3
    sheet = Image.new("RGBA", (W * sc + 2 * pad, (H * sc + pad) * len(ims) + pad), (29, 20, 70, 255))
    d = ImageDraw.Draw(sheet)
    for i, im in enumerate(ims):
        y = pad + i * (H * sc + pad)
        # 배경: 달 느낌의 보라 방사
        bg = Image.new("RGBA", (W * sc, H * sc), (29, 20, 70, 255))
        bd = ImageDraw.Draw(bg)
        for r in range(220, 0, -20):
            c = (42, 31, 107, 255) if (r // 20) % 2 else (59, 45, 143, 255)
            bd.ellipse((W * sc // 2 - r * 2, H * sc // 2 - r, W * sc // 2 + r * 2, H * sc // 2 + r), fill=c)
        sheet.paste(bg, (pad, y))
        sheet.alpha_composite(im.to_rgba().resize((W * sc, H * sc), Image.NEAREST), (pad, y))
        if labels:
            d.text((pad + 4, y + 2), labels[i], fill=(255, 255, 255, 255))
    sheet.convert("RGB").save(path)


SMALL = {
    "T": [".xxxxxxx.", "xxxxxxxxx"] + ["...xxx..."] * 9,
    "R": ["xxxxxxx..", "xxxxxxxx.", "xxx..xxx.", "xxx..xxx.", "xxxxxxxx.", "xxxxxxx..", "xxxxxxx..", "xxx.xxx..", "xxx..xxx.", "xxx..xxx.", "xxx...xxx"],
    "P": ["xxxxxxx..", "xxxxxxxx.", "xxx..xxx.", "xxx..xxx.", "xxxxxxxx.", "xxxxxxx.."] + ["xxx......"] * 5,
    "I": [".xxxxx.", "xxxxxxx"] + ["..xxx.."] * 7 + ["xxxxxxx", ".xxxxx."],
    "F": ["xxxxxxxx", "xxxxxxxx", "xxx.....", "xxx.....", "xxxxxx..", "xxxxxx.."] + ["xxx....."] * 5,
    "L": ["xxx....."] * 9 + ["xxxxxxxx", ".xxxxxxx"],
}


def small_logo():
    """작은 로고 80×16: 직접 설계한 9×11 비트맵 글리프, 세로 줄무늬 rainbow."""
    cv = Idx(80, 16)
    body = np.zeros((16, 80), bool)
    x = 3
    for ch in "TRIPFLIP":
        g = SMALL[ch]
        for yy, row in enumerate(g):
            for xx, c in enumerate(row):
                if c == "x":
                    body[2 + yy, x + xx] = True
        x += len(g[0]) + 1
    sil = K.dilate(body, True)
    cv.fill_mask(K.shift(sil, 1, 1) & ~sil, VOID)
    cv.fill_mask(sil & ~body, INK)
    ys, xs = np.nonzero(body)
    for y, x in zip(ys, xs):
        cv.a[y, x] = RAINBOW[(x // 3) % 6]
    hi = body & ~K.shift(body, 0, 1)
    cv.fill_mask(hi, WHITE)
    return cv


def main():
    ims = options()
    preview(ims, os.path.join(ROOT, "out", "art", "logo_options.png"), ["%s %s" % (k, STYLES[k]["name"]) for k in "ABC"])
    chosen = "A"
    main_im = ims["ABC".index(chosen)]
    K.save_asset(main_im, "logo", "logo_main", "logo", frames=1, style=chosen,
                 **meta_logo("logo_main", W, H, desc="타이틀 로고 TRIPFLIP(시안 %s 채택: 세로 줄무늬 버블)" % chosen,
                             anchor="중앙 상단 y=48", glitch="런타임(§8·§9.4)"))
    small = small_logo()
    K.save_asset(small, "logo", "logo_small", "logo", frames=1, **meta_logo("logo_small", small.w, small.h, desc="작은 로고(HUD·로딩·크레딧)"))
    return main_im, small


# ── AI2 시각 슬롭 개선 시안(채택·교체 안 함: 사용자 취향 판단) ──────────────────────────────
# 현행 로고의 생성형 티: 무지개 세로줄 채움 + 글자 속 눈알·소용돌이 + 무작위 반짝이 + 순환색 글로우.
# 시안 3종은 장식을 덜고 "코인 던지기"라는 한 가지 아이디어만 남긴다. 사이클링 인덱스는 쓰지 않는 정적 시안이다.
V2_NAMES = {"a": "리소 어긋남", "b": "앞면·뒷면 2색", "c": "코인 점"}


def _place(m, n):
    big = np.zeros((H, W), bool)
    x0 = (W - (ADV * 7 + GW)) // 2
    big[19:19 + GH, x0 + n * ADV:x0 + n * ADV + GW] = m
    return big


def _letter_masks(style):
    out = []
    for n, ch in enumerate("TRIPFLIP"):
        m, cnt = glyph(ch)
        if cnt is not None:
            m = m & ~cnt                      # 카운터는 진짜 구멍으로 둔다
        if style == "c" and ch == "I":        # I 의 위·아래 serif 를 없애고 위에 코인 점
            m = rr(GW, GH, 10, 17, 26, 54, 6)
        out.append(_place(m, n))
    return out


def _outline_all(cv, extra=None):
    m = cv.a >= 0
    cv.fill_mask(K.dilate(m, True) & ~m, INK)


def build_v2(style):
    cv = Idx(W, H)
    masks = _letter_masks(style)
    union = np.zeros((H, W), bool)
    for m in masks:
        union |= m

    def sh(m, dx, dy):
        return K.shift(m, dx, dy)

    if style == "a":
        # 리소 인쇄: 마젠타·시안 두 장이 어긋나게 겹치고 종이색(연노랑) 글자가 맨 위
        cv.fill_mask(sh(union, 4, 4), CY3)
        cv.fill_mask(sh(union, 2, 2) & ~union, MAG3)
        cv.fill_mask(union, YE4)
        hi = union & (~K.shift(union, 0, 1) | ~K.shift(union, 1, 0))
        cv.fill_mask(hi, WHITE)
    elif style == "b":
        for n, m in enumerate(masks):
            heads = n < 4
            body, shade, light = (YE3, OR2, YE4) if heads else (CY3, CY1, CY4)
            cv.fill_mask(sh(m, 3, 3) & ~union, shade)
            cv.fill_mask(m, body)
            cv.fill_mask(m & (~K.shift(m, 0, 1) | ~K.shift(m, 1, 0)), light)
    else:
        for n, m in enumerate(masks):
            cv.fill_mask(sh(m, 3, 3) & ~union, PLUM)
            cv.fill_mask(m, YE4)
            cv.fill_mask(m & (~K.shift(m, 0, 1) | ~K.shift(m, 1, 0)), WHITE)
        x0 = (W - (ADV * 7 + GW)) // 2
        ys, xs = np.mgrid[0:H, 0:W]
        for n, heads in ((2, True), (6, False)):
            cx, cy = x0 + n * ADV + 18, 27
            if heads:
                d = np.hypot(xs + 0.5 - cx, ys + 0.5 - cy)
                disc_m = d <= 8.5
                cv.fill_mask(sh(disc_m, 3, 3) & ~disc_m, PLUM)
                cv.fill_mask(disc_m, INK)
                cv.fill_mask(d <= 7.2, YE2)
                cv.fill_mask(d <= 5.6, OR2)
                cv.fill_mask((d <= 5.6) & (xs + ys > cx + cy + 3), OR1)
                cv.fill_mask(d <= 2.4, YE4)
                cv.set(int(cx - 4), int(cy - 4), WHITE)
            else:                              # 공중에서 옆면이 보이는 코인
                e = ((xs + 0.5 - cx) / 3.6) ** 2 + ((ys + 0.5 - cy) / 8.5) ** 2 <= 1
                cv.fill_mask(sh(e, 3, 3) & ~e, PLUM)
                cv.fill_mask(e, INK)
                e2 = ((xs + 0.5 - cx) / 2.4) ** 2 + ((ys + 0.5 - cy) / 7.2) ** 2 <= 1
                cv.fill_mask(e2, CY3)
                cv.fill_mask(e2 & (xs + 0.5 < cx), CY4)
    _outline_all(cv)
    return cv


def v2_mock(logo_rgba, path, label):
    bg = Image.open(os.path.join(ROOT, "assets", "bg", "bg_title_far.png")).convert("RGBA")
    bg.alpha_composite(logo_rgba, (160, 62))
    d = ImageDraw.Draw(bg)
    d.fontmode = "1"
    d.text((8, 6), label, font=ImageFont.truetype(os.path.join(ROOT, "assets", "fonts", "neodgm.woff2"), 16), fill=(255, 255, 255, 255))
    bg.convert("RGB").save(path)
    return bg


def v2_main():
    out = os.path.join(ROOT, "out", "pt")
    os.makedirs(out, exist_ok=True)
    cur = Image.open(os.path.join(ROOT, "assets", "logo", "logo_main.png")).convert("RGBA")
    mocks = [v2_mock(cur, os.path.join(out, "logo_v2_current.png"), "현행(무지개 세로줄 + 눈알)")]
    for k in "abc":
        im = build_v2(k).to_rgba()
        im.save(os.path.join(out, "logo_v2_%s_raw.png" % k))
        mocks.append(v2_mock(im, os.path.join(out, "logo_v2_%s.png" % k), "시안 %s %s" % (k.upper(), V2_NAMES[k])))
    sheet = Image.new("RGB", (1280, 720))
    for i, m in enumerate(mocks):
        sheet.paste(m.convert("RGB"), ((i % 2) * 640, (i // 2) * 360))
    sheet.save(os.path.join(out, "logo_v2_compare.png"))
    print("ok", [os.path.join(out, "logo_v2_%s.png" % k) for k in "abc"])


if __name__ == "__main__":
    if "--v2" in sys.argv:
        v2_main()
        sys.exit(0)
    a, b = main()
    sheet = Image.new("RGBA", (W * 3, 96 * 3 + 100), (29, 20, 70, 255))
    sheet.alpha_composite(a.to_rgba().resize((W * 3, 96 * 3), 0), (0, 0))
    sheet.alpha_composite(b.to_rgba().resize((b.w * 3, b.h * 3), 0), (20, 96 * 3 + 8))
    sheet.convert("RGB").save(os.path.join(ROOT, "out", "art", "logo_final.png"))
    print("ok", b.w, b.h)
