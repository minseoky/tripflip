"""모티프 2/3: 트립·신비·도구 계열."""
import math

from glyphcore import grid, motif, Canvas  # noqa: F401


@motif("swirl", nobevel=True)
def _swirl(c):
    cx = cy = 7.5
    for i in range(0, 420):
        a = i * 0.05
        r = 0.7 + a * 0.40
        if r > 7.0:
            break
        x, y = cx + r * math.cos(a), cy + r * math.sin(a)
        c.ellipse(x, y, 1.15, 1.15, "L")
    # 안쪽 그림자(아래 오른쪽) — 나선 위에 S 1px
    for y in range(15):
        for x in range(15):
            if c.get(x, y) == "L" and (c.get(x + 1, y + 1) == "." or c.get(x, y + 1) == "."):
                c.set(x, y, "S")
    c.ellipse(7.5, 7.5, 1.4, 1.4, "A")


grid("mushroom", [
    "....AAAAAA....",
    "..AAAAAAAAAA..",
    ".AALLAAAALLAAA",
    ".AALLAAAAAAAAS",
    "AAAAAAALLAAAAS",
    "AAAAAAALLAAAAS",
    "SSSSSSSSSSSSSS",
    "....LLLLLL....",
    ".....LLLLS....",
    ".....LLLLS....",
    "....LLLLLLS...",
    "....SSSSSSS...",
])


@motif("spore", nobevel=True)
def _spore(c):
    for (x, y, r, col) in ((4, 9, 3.1, "L"), (10, 5, 2.6, "L"), (11, 11, 2.0, "L"), (5, 3, 1.5, "L")):
        c.ellipse(x, y, r, r, col)
        c.ellipse(x + 0.6, y + 0.6, r * 0.55, r * 0.55, "S")
        c.set(x - r * 0.45, y - r * 0.45, "A")
    for p in ((8, 8), (13, 8), (2, 5), (8, 13), (1, 13), (14, 2)):
        c.set(*p, "A")


@motif("eye", nobevel=True)
def _eye(c):
    for x in range(0, 16):
        u = (x - 7.5) / 7.7
        h = 4.6 * max(0.0, 1 - u * u) ** 0.75
        for y in range(16):
            d = abs(y - 7.5)
            if d <= h:
                c.set(x, y, "K" if d > h - 1.0 else "L")
    c.ellipse(7.5, 7.5, 3.2, 3.2, "A")
    c.ellipse(7.5, 7.5, 1.7, 1.7, "K")
    c.set(6, 6, "L")
    for x in range(16):  # 아래 눈꺼풀 그림자
        if c.get(x, 11) == "L":
            c.set(x, 11, "S")


@motif("third_eye", nobevel=True)
def _third(c):
    for (cx, cy) in ((7.5, 3.5), (3.5, 10.5), (11.5, 10.5)):
        c.ellipse(cx, cy, 3.6, 2.9, "L")
        c.ellipse(cx, cy, 3.6, 2.9, "K", inner=(2.6, 1.9))
        c.ellipse(cx, cy, 1.3, 1.3, "A")
        c.set(cx, cy, "K")
    c.line(7, 7, 4, 8, "S")
    c.line(8, 7, 11, 8, "S")


@motif("moon", nobevel=True)
def _moon(c):
    for y in range(16):
        for x in range(16):
            a = ((x - 7.0) ** 2 + (y - 7.5) ** 2) <= 6.6 ** 2
            b = ((x - 10.2) ** 2 + (y - 5.6) ** 2) <= 5.6 ** 2
            if a and not b:
                c.set(x, y, "L")
    for y in range(16):
        for x in range(16):
            if c.get(x, y) == "L" and (c.get(x + 1, y + 1) == "." or c.get(x, y + 1) == "."):
                c.set(x, y, "S")
    for p in ((12, 3), (13, 9), (11, 13)):
        c.set(*p, "A")
    c.set(12, 2, "A"); c.set(12, 4, "A"); c.set(11, 3, "A"); c.set(13, 3, "A")


@motif("mirror", nobevel=True)
def _mirror(c):
    c.ellipse(7.5, 6.0, 5.8, 5.8, "K")
    c.ellipse(7.5, 6.0, 4.6, 4.6, "L")
    c.line(5, 4, 8, 3, "A"); c.line(4, 6, 6, 4, "A")
    c.set(10, 8, "S"); c.set(10, 9, "S"); c.set(9, 10, "S"); c.set(8, 10, "S")
    c.rect(7, 12, 8, 15, "K")
    c.rect(6, 15, 9, 15, "K")


grid("crown", [
    "L...LL..LL...L",
    "LL..LL..LL..LL",
    "LLL.LLL.LLL.LL",
    "LLLLLLLLLLLLLL",
    "LLLLLLLLLLLLLS",
    "LKLLLALLALLKLS",
    "LLLLLLLLLLLLLS",
    "SSSSSSSSSSSSSS",
])

grid("key", [
    "..LLLL..........",
    ".LLKKLL.........",
    "LLK..KLL........",
    "LL....LLLLLLLLLL",
    "LLK..KLLLLLLLLLS",
    ".LLKKLL..SSSLLLS",
    "..LLLL......LLLS",
    "............LLS.",
    "..........LLLS..",
])

@motif("tear", nobevel=True)
def _tear(c):
    c.poly([(7.5, 0.5), (11.5, 7.5), (3.5, 7.5)], "L")
    c.ellipse(7.5, 10.0, 4.6, 4.6, "L")
    for y in range(16):
        for x in range(16):
            if c.get(x, y) == "L" and (c.get(x + 1, y + 1) == "." or c.get(x, y + 1) == "." or c.get(x + 1, y) == "."):
                c.set(x, y, "S")
    c.ellipse(7.5, 10.0, 3.0, 3.0, "L")
    c.set(5, 9, "A"); c.set(5, 10, "A"); c.set(6, 8, "A")


grid("butterfly", [
    "LL..........LL",
    "LLLL..KK..LLLL",
    "LLLLLLKKLLLLLL",
    "LLALLLKKLLLALL",
    "LLLLLLKKLLLLLL",
    ".LLLLLKKLLLLL.",
    "..SSLLKKLLSS..",
    "..LLLLKKLLLL..",
    ".LLLAALLAALLL.",
    ".LLLLL..LLLLL.",
    "..LLL....LLL..",
    "...S......S...",
])


@motif("clock", nobevel=True)
def _clock(c):
    c.ellipse(7.5, 7.5, 7.2, 7.2, "L")
    c.ellipse(7.5, 7.5, 7.2, 7.2, "K", inner=(6.2, 6.2))
    for (x, y) in ((7, 2), (8, 2), (7, 13), (8, 13), (2, 7), (2, 8), (13, 7), (13, 8)):
        c.set(x, y, "K")
    c.line(7, 7, 7, 3, "K"); c.line(8, 7, 8, 3, "K")
    c.line(8, 8, 11, 10, "A", 1); c.line(8, 9, 11, 11, "A", 1)
    c.rect(7, 7, 8, 8, "K")


grid("hourglass", [
    "KKKKKKKKKKK",
    "KLLLLLLLLLK",
    ".KLLLLLLLK.",
    "..KLLALLK..",
    "...KLALK...",
    "....KAK....",
    "....KAK....",
    "...KLALK...",
    "..KLAAALK..",
    ".KLAAAAALK.",
    "KLAAAAAAALK",
    "KKKKKKKKKKK",
])

grid("cloud", [
    "......LLLL......",
    "....LLLLLLLL....",
    "..LLLLLLLLLLL...",
    ".LLLLLLLLLLLLLL.",
    "LLLLLLLLLLLLLLLS",
    "LLLLLLLLLLLLLLLS",
    ".LLLLLLLLLLLLLS.",
    "..SSSSSSSSSSSS..",
])


@motif("ripple", nobevel=True)
def _ripple(c):
    c.ellipse(7.5, 7.5, 7.4, 7.4, "L", inner=(6.2, 6.2))
    c.ellipse(7.5, 7.5, 5.0, 5.0, "L", inner=(3.9, 3.9))
    c.ellipse(7.5, 7.5, 2.6, 2.6, "A")
    for y in range(16):
        for x in range(16):
            if c.get(x, y) == "L" and x + y > 15 and (c.get(x + 1, y + 1) == "." or c.get(x + 1, y) == "." or c.get(x, y + 1) == "."):
                c.set(x, y, "S")


grid("lock", [
    "...KKKKKK...",
    "..KK....KK..",
    "..K......K..",
    "..K......K..",
    "LLLLLLLLLLLL",
    "LLLLLLLLLLLS",
    "LLLLLKKLLLLS",
    "LLLLKKKKLLLS",
    "LLLLLKKLLLLS",
    "LLLLLKKLLLLS",
    "LLLLLLLLLLLS",
    "SSSSSSSSSSSS",
])


@motif("gear", nobevel=True)
def _gear(c):
    cx = cy = 7.5
    for k in range(8):
        a = math.radians(45 * k)
        x, y = cx + 6.0 * math.cos(a), cy + 6.0 * math.sin(a)
        c.ellipse(x, y, 1.9, 1.9, "L")
    c.ellipse(cx, cy, 5.6, 5.6, "L")
    for y in range(16):
        for x in range(16):
            if c.get(x, y) == "L" and (c.get(x + 1, y + 1) == "." or c.get(x + 1, y) == "." or c.get(x, y + 1) == "."):
                c.set(x, y, "S")
    c.ellipse(cx, cy, 2.6, 2.6, "K")
    c.ellipse(cx, cy, 1.2, 1.2, "A")


@motif("comet", nobevel=True)
def _comet(c):
    for i in range(0, 12):
        t = i / 11
        x, y = 12 - 11 * t, 3 + 11 * t
        r = 1.0 + 1.0 * (1 - t) * 0.0
        for dx, dy, col in ((0, 0, "A"), (-1, 0, "A"), (0, -1, "A")):
            if i % 1 == 0 and (i < 9 or dx == 0):
                c.set(x + dx - 3 * (1 - t) + 3 * (1 - t), y + dy, col)
    c.line(13, 2, 3, 12, "A")
    c.line(11, 1, 1, 11, "A")
    c.line(15, 4, 5, 14, "A")
    c.ellipse(11.5, 4.5, 3.2, 3.2, "L")
    for y in range(16):
        for x in range(16):
            if c.get(x, y) == "L" and (c.get(x + 1, y + 1) == "." or c.get(x, y + 1) == "."):
                c.set(x, y, "S")
    c.set(10, 3, "L"); c.set(11, 3, "L")


grid("card", [
    "KKKKKKKKKK",
    "KLLLLLLLLK",
    "KLALLLLLLK",
    "KLLLLLLLLK",
    "KLLLALALLK",
    "KLLALLLALK",
    "KLLALLLALK",
    "KLLLALALLK",
    "KLLLLALLLK",
    "KLLLLLLLLK",
    "KLLLLLLALK",
    "KLLLLLLLLK",
    "KSSSSSSSSK",
    "KKKKKKKKKK",
])
