"""모티프 4/4: 재작업(이전 묶음의 같은 이름을 덮어씀) + 신규 모티프."""
import math

from glyphcore import grid, motif, Canvas  # noqa: F401


def _shade(c, src="L", dst="S"):
    """src 픽셀의 오른쪽·아래·우하 대각이 비면 dst 로(우하 그림자)."""
    for y in range(16):
        for x in range(16):
            if c.get(x, y) == src and (c.get(x + 1, y) == "." or c.get(x, y + 1) == "."):
                c.set(x, y, dst)


def _rot_ellipse(c, cx, cy, rx, ry, deg, ch):
    a = math.radians(deg)
    for y in range(16):
        for x in range(16):
            dx, dy = x - cx, y - cy
            u = dx * math.cos(a) + dy * math.sin(a)
            v = -dx * math.sin(a) + dy * math.cos(a)
            if (u / rx) ** 2 + (v / ry) ** 2 <= 1.0:
                c.set(x, y, ch)


# ---------------------------------------------------------------- 재작업
grid("clover", [
    "..LLL..LLL..",
    ".LLLLL.LLLLL",
    "LLLLLL.LLLLLL",
    "LLLLLL.LLLLLL",
    ".LLLLL.LLLLL",
    "..LLL..LLL..",
    ".....AA.....",
    "..LLL..LLL..",
    ".LLLLL.LLLLL",
    "LLLLLL.LLLLLL",
    "LLLLLL.LLLLLL",
    ".LLLLL.LLLLL",
    "..LLL.KLLL..",
    "......K.....",
])


@motif("swirl", nobevel=True)
def _swirl(c):
    cx = cy = 7.5
    a = 0.0
    while True:
        r = 1.0 + 0.62 * a
        if r > 6.6:
            break
        x, y = cx + r * math.cos(a), cy + r * math.sin(a)
        c.ellipse(x, y, 1.05, 1.05, "L")
        a += 0.07
    _shade(c)
    c.ellipse(cx, cy, 1.0, 1.0, "A")


@motif("cookie", nobevel=True)
def _cookie(c):
    c.ellipse(7.0, 7.0, 6.6, 6.6, "L")
    c.ellipse(13.0, 2.0, 3.0, 3.0, ".")          # 한 입 베어 문 자국
    for p in ((4, 4), (8, 6), (5, 9), (9, 10), (3, 7)):
        c.rect(p[0], p[1], p[0] + 1, p[1] + 1, "K")
    _shade(c)
    c.line(9, 12, 15, 14, "A", 2)                  # 삐져나온 점괘 종이
    c.set(15, 13, ".")


@motif("dart", nobevel=True)
def _dart(c):
    c.line(2, 13, 11, 4, "L", 2)
    c.poly([(10, 6), (12, 3), (15, 0), (14, 5), (11, 8)], "K")
    for i in range(3):
        px, py = 2 + i * 1.6, 13 - i * 1.6
    c.poly([(0, 9), (5, 14), (2, 15), (0, 15)], "A")
    c.poly([(1, 10), (4, 13), (6, 12), (3, 9)], "A")
    _shade(c)


@motif("hammer", nobevel=True)
def _hammer(c):
    c.line(1, 14, 9, 6, "L", 2)
    d = (1 / math.sqrt(2), -1 / math.sqrt(2))
    p = (1 / math.sqrt(2), 1 / math.sqrt(2))
    cx, cy = 10.0, 5.0
    for y in range(16):
        for x in range(16):
            u = (x - cx) * p[0] + (y - cy) * p[1]
            v = (x - cx) * d[0] + (y - cy) * d[1]
            if abs(u) <= 5.2 and abs(v) <= 3.0:
                c.set(x, y, "A" if abs(u) > 3.6 else "L")
    c.line(2, 14, 4, 12, "K", 2)
    _shade(c)
    _shade(c, "A", "K")


@motif("horn", nobevel=True)
def _horn(c):
    c.poly([(1, 6), (1, 10), (11, 15), (11, 1)], "L")
    c.rect(0, 6, 2, 9, "K")
    c.ellipse(11.5, 8, 2.0, 7.0, "A")
    c.ellipse(11.5, 8, 1.0, 5.6, "K")
    for (x, y) in ((14, 4), (15, 8), (14, 12)):
        c.set(x, y, "S")
    _shade(c)


@motif("bean", nobevel=True)
def _bean(c):
    _rot_ellipse(c, 7.5, 7.5, 7.0, 4.2, -35, "A")
    _rot_ellipse(c, 6.6, 6.4, 3.4, 1.2, -35, "L")
    c.set(10, 10, "K")
    for y in range(16):
        for x in range(16):
            if c.get(x, y) == "A" and (c.get(x + 1, y + 1) == "." or c.get(x, y + 1) == "."):
                c.set(x, y, "S")


grid("seed", [
    ".LLL.....LLL.",
    "LLLLL...LLLLL",
    "LLLLLL.LLLLLS",
    ".LLLLLLLLLLS.",
    "..SSLLLLLSS..",
    "......KK.....",
    "......KK.....",
    "....KKKKKK...",
    "..KKKKKKKKKK.",
    ".KKKKKKKKKKKK",
])


grid("thorn", [
    ".....L.......L..",
    "....LLL.....LLL.",
    "....LLL.....LLL.",
    "..L.LLL..L..LLL.",
    ".LLLLLLL.LL.LLLL",
    ".LLLLLLLLLLLLLLL",
    "LLLLLLLLLLLLLLLS",
    "SSSSSSSSSSSSSSSS",
])


@motif("crack", nobevel=True)
def _crack(c):
    zig = [0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, -1, 0, 1]
    for yy in range(0, 14):
        x0 = 7 + zig[yy]
        for x in range(1, x0):
            c.set(x, yy + 1, "L")
        for x in range(x0 + 2, 15):
            c.set(x, yy + 2 if yy + 2 < 16 else yy + 1, "L")
        c.set(x0, yy + 1, "K"); c.set(x0 + 1, yy + 1, "K")
    c.set(8, 15, "A"); c.set(9, 15, "A")
    c.set(2, 1, "L")
    _shade(c)


@motif("record", nobevel=True)
def _record(c):
    c.ellipse(7.5, 7.5, 7.4, 7.4, "L")
    c.ellipse(7.5, 7.5, 7.4, 7.4, "S", inner=(6.6, 6.6))
    c.line(2, 5, 5, 2, "S"); c.line(2, 7, 7, 2, "S")
    c.line(13, 10, 10, 13, "S"); c.line(13, 8, 8, 13, "S")
    c.ellipse(7.5, 7.5, 2.8, 2.8, "A")
    c.rect(7, 7, 8, 8, "K")


# ---------------------------------------------------------------- 신규
@motif("snowflake", nobevel=True)
def _snow(c):
    cx = cy = 7.5
    for k in range(6):
        a = math.radians(60 * k + 90)
        c.line(cx, cy, cx + 7.2 * math.cos(a), cy - 7.2 * math.sin(a), "L")
        bx, by = cx + 4.2 * math.cos(a), cy - 4.2 * math.sin(a)
        for s in (-1, 1):
            b = a + s * math.radians(55)
            c.line(bx, by, bx + 2.6 * math.cos(b), by - 2.6 * math.sin(b), "L")
    c.rect(7, 7, 8, 8, "A")


@motif("wave", nobevel=True)
def _wave(c):
    for k, (y0, col) in enumerate(((3.0, "L"), (7.5, "L"), (12.0, "S"))):
        for x in range(16):
            y = y0 + 1.7 * math.sin(x * 0.62 + k * 1.3)
            c.set(x, y, col); c.set(x, y + 1, col)
    c.set(2, 1, "A"); c.set(9, 5, "A")


@motif("chain", nobevel=True)
def _chain(c):
    c.line(3, 12, 12, 3, "S", 2)
    for (x, y) in ((3.5, 12.0), (8.0, 7.5), (12.5, 3.0)):
        c.ellipse(x, y, 3.1, 3.1, "L")
        c.ellipse(x, y, 1.1, 1.1, "K")
    for y in range(16):
        for x in range(16):
            if c.get(x, y) == "L" and (c.get(x + 1, y + 1) == "." or c.get(x, y + 1) == "."):
                c.set(x, y, "S")
    c.set(2, 10, "A"); c.set(13, 5, "A")


@motif("twin", nobevel=True)
def _twin(c):
    c.ellipse(5.5, 5.5, 5.4, 5.4, "S")
    c.ellipse(5.5, 5.5, 3.6, 3.6, "K", inner=(2.8, 2.8))
    c.ellipse(10.0, 10.0, 5.4, 5.4, "K")
    c.ellipse(10.0, 10.0, 4.4, 4.4, "L")
    c.ellipse(10.0, 10.0, 2.6, 2.6, "S", inner=(1.8, 1.8))
    c.rect(9, 9, 10, 10, "A")


@motif("cycle", nobevel=True)
def _cycle(c):
    cx = cy = 7.5
    a = 95.0
    while a > -175:
        r = math.radians(a)
        c.ellipse(cx + 5.4 * math.cos(r), cy - 5.4 * math.sin(r), 1.3, 1.3, "L")
        a -= 3
    r = math.radians(-175)
    ex, ey = cx + 5.4 * math.cos(r), cy - 5.4 * math.sin(r)
    tx, ty = math.sin(r), math.cos(r)
    px, py = math.cos(r), -math.sin(r)
    c.poly([(ex + px * 4.4, ey + py * 4.4), (ex - px * 4.4, ey - py * 4.4), (ex + tx * 5.2, ey + ty * 5.2)], "L")
    _shade(c)
    c.rect(7, 7, 8, 8, "A")


grid("flip", [
    ".......LL...",
    "........LLL.",
    "LLLLLLLLLLLLL",
    "........LLL.",
    ".......LL...",
    ".............",
    "...LL........",
    ".LLL.........",
    "LLLLLLLLLLLLL",
    ".LLL.........",
    "...LL........",
])


@motif("slashes", nobevel=True)
def _slashes(c):
    for i in range(3):
        x = 2 + 4 * i
        c.poly([(x + 0.0, 15), (x + 2.5, 15), (x + 7.0, 1), (x + 6.0, 1)], "L")
    _shade(c)


@motif("wind", nobevel=True)
def _wind(c):
    c.line(0, 4, 9, 4, "L", 2); c.ellipse(10.0, 3.0, 2.6, 2.6, "L", inner=(1.1, 1.1))
    c.line(3, 8, 14, 8, "L", 2)
    c.line(0, 12, 8, 12, "L", 2); c.ellipse(9.0, 11.0, 2.6, 2.6, "L", inner=(1.1, 1.1))
    c.set(1, 6, "A"); c.set(14, 13, "A"); c.set(14, 3, "A")
    _shade(c)


grid("rain", [
    "....LLLLLL....",
    "..LLLLLLLLLL..",
    ".LLLLLLLLLLLLL",
    "LLLLLLLLLLLLLS",
    ".SSSSSSSSSSSS.",
    "..A...A...A...",
    ".A...A...A....",
    "...A...A...A..",
    "..A...A...A...",
])


@motif("net", nobevel=True)
def _net(c):
    c.ellipse(7.5, 7.5, 7.3, 7.3, "L", inner=(6.0, 6.0))
    for y in range(16):
        for x in range(16):
            if math.hypot(x - 7.5, y - 7.5) <= 6.2 and ((x + y) % 5 == 0 or (x - y) % 5 == 0):
                c.set(x, y, "L" if c.get(x, y) == "." else c.get(x, y))
    c.rect(7, 7, 8, 8, "A")
    _shade(c)


@motif("infinity", nobevel=True)
def _inf(c):
    c.ellipse(4.6, 7.5, 4.6, 4.0, "L", inner=(2.6, 2.0))
    c.ellipse(10.4, 7.5, 4.6, 4.0, "L", inner=(2.6, 2.0))
    c.rect(7, 6, 8, 9, "L")
    c.rect(7, 7, 8, 8, "A")
    _shade(c)


@motif("dial", nobevel=True)
def _dial(c):
    cx, cy = 7.5, 11.0
    for y in range(16):
        for x in range(16):
            d = math.hypot(x - cx, y - cy)
            ang = math.degrees(math.atan2(cy - y, x - cx))
            if 5.0 <= d <= 7.4 and 0 <= ang <= 180:
                c.set(x, y, "L")
    for a in (20, 60, 100, 140, 180):
        r = math.radians(a)
        c.set(cx + 4.0 * math.cos(r), cy - 4.0 * math.sin(r), "K")
    c.line(cx, cy, cx + 4.6, cy - 5.2, "A", 1)
    c.line(cx + 1, cy, cx + 5.6, cy - 5.2, "A", 1)
    c.ellipse(cx, cy, 1.8, 1.8, "K")
    c.rect(0, 14, 15, 14, "S")
    _shade(c)


@motif("null", nobevel=True)
def _null(c):
    c.ellipse(7.5, 7.5, 6.8, 6.8, "L", inner=(5.0, 5.0))
    c.line(3, 12, 12, 3, "S", 2)
    _shade(c)


@motif("constellation", nobevel=True)
def _const(c):
    c.line(3, 11, 7, 4, "S"); c.line(7, 4, 12, 9, "S"); c.line(12, 9, 14, 3, "S")
    for (x, y, big) in ((3, 11, 1), (7, 4, 2), (12, 9, 1), (14, 3, 1)):
        c.set(x, y, "L")
        if big:
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                c.set(x + dx, y + dy, "L")
    c.set(7, 4, "A")
    c.set(1, 2, "A"); c.set(10, 13, "A")


grid("glove", [
    ".......LL.......",
    "....LL.LL.LL....",
    "....LL.LL.LL..LL",
    "....LL.LL.LL..LL",
    "....LL.LL.LL..LL",
    ".L..LLLLLLLLLLLL",
    ".LL.LLLLLLLLLLLS",
    "..LLLLLLLLLLLLLS",
    "..LLLLLLLLLLLLS.",
    "...LLLLLLLLLLS..",
    "....KKKKKKKKS...",
    "....AAAAAAAA....",
    "....AAAAAAAA....",
])


@motif("spore", nobevel=True)
def _spore(c):
    for (x, y, r) in ((4.6, 9.4, 3.8), (10.4, 4.6, 3.2), (11.0, 11.6, 2.4)):
        c.ellipse(x, y, r, r, "L")
        c.ellipse(x + r * 0.35, y + r * 0.35, r * 0.62, r * 0.62, "S")
        c.set(x - r * 0.45, y - r * 0.45, "A")
    for p in ((6, 3), (2, 3), (14, 9), (7, 14)):
        c.set(*p, "A")


@motif("bubble", nobevel=True)
def _bubble(c):
    c.ellipse(7.5, 7.5, 7.0, 7.0, "L", inner=(5.8, 5.8))
    c.ellipse(7.5, 7.5, 5.8, 5.8, "S", inner=(5.0, 5.0))
    for p in ((4, 4), (3, 5), (3, 6), (4, 3), (5, 3), (6, 3)):
        c.set(*p, "A")
    c.set(10, 10, "L"); c.set(11, 9, "L"); c.set(11, 11, "S")
    c.rect(7, 12, 8, 12, "S")


@motif("burst", nobevel=True)
def _burst(c):
    pts = []
    n = 12
    for i in range(2 * n):
        a = math.pi * i / n - math.pi / 2
        r = 7.6 if i % 2 == 0 else 4.2
        pts.append((7.5 + r * math.cos(a) + 0.5, 7.5 + r * math.sin(a) + 0.5))
    c.poly(pts, "L")
    _shade(c)
    c.ellipse(7.5, 7.5, 2.6, 2.6, "A")
    c.set(6, 6, "L")
