"""모티프 5/5: F4 코인 풀 v2 신규 코인용 글리프(A5). K 선 · S 그림자 · L 본색 · A 강조."""
import math

from glyphcore import grid, motif, Canvas  # noqa: F401


def _shade(c, src="L", dst="S"):
    for y in range(16):
        for x in range(16):
            if c.get(x, y) == src and (c.get(x + 1, y) == "." or c.get(x, y + 1) == "."):
                c.set(x, y, dst)


# ---------------------------------------------------------------- 껍질·갑각
# ---------------------------------------------------------------- 불·열기
grid("ember", [
    "....A.....A...",
    "...AAA...AAA..",
    "....A..A..A...",
    "......AAA.....",
    ".A.....A...A..",
    "AAA...L...AAA.",
    ".A...LLL...A..",
    "...LLLLLLL....",
    "..LLLLLLLLL...",
    ".LLKLLLLLKLL..",
    "LLLLLLLLLLLLL.",
])


@motif("coal", nobevel=True)
def _coal(c):
    c.poly([(1, 10), (3, 4), (8, 2), (13, 5), (14, 11), (9, 14), (3, 14)], "L")
    c.line(5, 5, 8, 9, "K")
    c.line(8, 9, 12, 8, "K")
    c.line(8, 9, 7, 13, "K")
    for p in ((6, 7), (9, 10), (7, 11)):
        c.set(*p, "A")
    _shade(c)


@motif("kiln", nobevel=True)
def _kiln(c):
    c.rect(1, 3, 14, 14, "L")
    c.rect(1, 3, 14, 4, "K")
    for y in (7, 11):
        c.line(1, y, 14, y, "K")
    c.ellipse(7.5, 14.0, 4.0, 5.5, "K")
    c.ellipse(7.5, 14.0, 3.0, 4.5, "A")
    c.rect(7, 12, 8, 14, "L")
    c.rect(12, 0, 13, 3, "L")
    _shade(c)


@motif("fuse", nobevel=True)
def _fuse(c):
    pts = [(2, 14), (3, 11), (6, 10), (8, 7), (6, 4), (9, 3), (12, 5)]
    for a, b in zip(pts, pts[1:]):
        c.line(a[0], a[1], b[0], b[1], "L", 2)
    c.line(2, 14, 3, 11, "K", 1)
    for p in ((13, 4), (14, 2), (12, 1), (14, 6), (11, 2)):
        c.set(*p, "A")
    c.set(13, 3, "A")
    c.set(12, 2, "A")
    _shade(c)


@motif("hedgehog", nobevel=True)
def _hedgehog(c):
    c.ellipse(8.0, 9.0, 6.5, 5.0, "L")
    for i in range(-4, 5):
        x = 8 + i * 1.5
        c.line(x, 5, x + i * 0.6, 1 + abs(i) * 0.5, "K")
    c.poly([(0, 11), (5, 8), (6, 13)], "L")
    c.set(1, 11, "K")
    c.set(3, 10, "K")
    c.rect(4, 13, 5, 14, "K")
    c.rect(10, 13, 11, 14, "K")
    c.set(4, 10, "A")
    _shade(c)


# ---------------------------------------------------------------- 소리·번개
grid("note", [
    "...LLLLLLL",
    "...LLLLLLL",
    "...LK....L",
    "...LK....L",
    "...LK....L",
    "...LK....L",
    ".LLLK.LLLL",
    "LLLLK.LLLL",
    ".LLL...LLL",
])

grid("mic", [
    "..LLLL..",
    ".LKLKLL.",
    ".LLKLKL.",
    ".LKLKLL.",
    "..LLLL..",
    "..AAAA..",
    "...LL...",
    "...LL...",
    "...LL...",
    "...KK...",
])


@motif("zigzag", nobevel=True)
def _zigzag(c):
    pts = [(1, 12), (5, 3), (8, 12), (11, 3), (14, 12)]
    for a, b in zip(pts, pts[1:]):
        c.line(a[0], a[1], b[0], b[1], "L", 2)
    for p in pts[1:4:2]:
        c.set(p[0], p[1] - 1, "A")
        c.set(p[0] + 1, p[1] - 1, "A")
    _shade(c)


@motif("thunder", nobevel=True)
def _thunder(c):
    for (x, y, r) in ((4.0, 5.0, 3.2), (8.0, 3.5, 3.6), (11.5, 5.5, 3.0)):
        c.ellipse(x, y, r, r, "L")
    c.rect(2, 5, 13, 8, "L")
    c.poly([(8, 8), (11, 8), (9, 11), (12, 11), (7, 15), (8, 12), (6, 12)], "A")
    _shade(c)


@motif("whip", nobevel=True)
def _whip(c):
    c.rect(1, 12, 3, 14, "K")
    c.line(3, 12, 6, 7, "L", 2)
    c.line(6, 7, 10, 7, "L", 2)
    c.line(10, 7, 13, 3, "L", 1)
    c.line(13, 3, 15, 4, "L", 1)
    c.set(14, 2, "A")
    c.set(15, 3, "A")
    c.set(14, 5, "A")
    c.set(15, 5, "A")
    _shade(c)


# ---------------------------------------------------------------- 하늘·그림자
@motif("sunspot", nobevel=True)
def _sunspot(c):
    for i in range(8):
        a = math.pi * i / 4
        c.line(7.5 + 4.8 * math.cos(a), 7.5 + 4.8 * math.sin(a), 7.5 + 7.2 * math.cos(a), 7.5 + 7.2 * math.sin(a), "A")
    c.ellipse(7.5, 7.5, 4.6, 4.6, "L")
    for p in ((6, 5), (9, 8), (5, 9)):
        c.rect(p[0], p[1], p[0] + 1, p[1] + 1, "K")
    _shade(c)


@motif("planet", nobevel=True)
def _planet(c):
    c.ellipse(7.5, 7.5, 4.8, 4.8, "L")
    c.ellipse(5.5, 5.5, 1.2, 1.2, "S")
    for t in range(40):
        a = math.pi * 2 * t / 40
        x = 7.5 + 7.6 * math.cos(a)
        y = 7.5 + 2.2 * math.sin(a) + (x - 7.5) * -0.35
        if math.sin(a) > 0 or abs(x - 7.5) > 4.8:
            c.set(round(x), round(y), "A")
            c.set(round(x), round(y) + 1, "A")
    _shade(c)


grid("candle", [
    "......A.....",
    ".....AA.....",
    ".....AA.....",
    "......K.....",
    "....LLLLL...",
    "....LLLLL...",
    "....LLLLLL..",
    "....LLLLL...",
    "....LLLLL...",
    "..KKKKKKKKK.",
    "..KLLLLLLLK.",
    "...KKKKKKK..",
])

grid("crow", [
    "........LLL...",
    ".......LLLLL..",
    "..L...LLALLLLK",
    ".LLL.LLLLLL...",
    "LLLLLLLLLLL...",
    ".LLLLLLLLLL...",
    "..LLLLLLLL....",
    "...LLLLLL.....",
    "....KK.KK.....",
    "....KK.KK.....",
])

grid("moth", [
    "..K........K..",
    "...K......K...",
    "LLL.LL..LL.LLL",
    "LLLLLLLLLLLLLL",
    "LKKLLLKKLLLKKL",
    "LLKLLLKKLLLKLL",
    ".LLLLLKKLLLLL.",
    "..LLLLAALLLL..",
    "...LLL..LLL...",
    "....LL..LL....",
])

grid("cat", [
    "L........L",
    "LL......LL",
    "LLL....LLL",
    "LLLLLLLLLL",
    "LLLLLLLLLL",
    "LAKLLLLKAL",
    "LAKLLLLKAL",
    "LLLLKKLLLL",
    "LLKLLLLKLL",
    ".LLLKKLLL.",
    "..LLLLLL..",
])

grid("skull", [
    "..LLLLLLLL..",
    ".LLLLLLLLLL.",
    "LLLLLLLLLLLL",
    "LKKKLLLLKKKL",
    "LKKKLLLLKKKL",
    "LLKLLKKLLKLL",
    ".LLLLKKLLLL.",
    "..LLLLLLLL..",
    "..LKLKLKLL..",
    "..LKLKLKLL..",
    "...AAAAAA...",
])

grid("puppet", [
    ".KKKKKKKKKK.",
    "..K..K..K...",
    "..K.LLLL.K..",
    "..K.LAAL.K..",
    "...LLLLLL...",
    "..LLLLLLLL..",
    ".L.LLLLLL.L.",
    "..LLL..LLL..",
    "..LL....LL..",
    "..LL....LL..",
])

grid("doll", [
    "...LLLL...",
    "..LLLLLL..",
    "..LKLLKL..",
    "..LLLLLL..",
    "...LLLL...",
    "LLLLALLLLL",
    "LLLLLLALLL",
    "LLLLLLLLLL",
    "..LLLLLL..",
    "..LL..LL..",
    "..LL..LL..",
])

grid("mask", [
    "..LLLLLLLL..",
    ".LLLLLLLLLL.",
    "LLLLLLLLLLLL",
    "LKKLLLLLKKLL",
    "LKKLLLLLKKLL",
    "LLLLLLLLLLLL",
    "LLKLLLLLLKLL",
    ".LLKKKKKKLL.",
    "..LLLLLLLL..",
    "...AAAAAA...",
])

grid("nova", [
    ".......AA.......",
    ".......AA.......",
    "..A....LL....A..",
    "...A...LL...A...",
    "....A.LLLL.A....",
    ".....ALLLLA.....",
    "......LLLL......",
    "AAL.LLLLLLLL.LAA",
    "AAL.LLLLLLLL.LAA",
    "......LLLL......",
    ".....ALLLLA.....",
    "....A.LLLL.A....",
    "...A...LL...A...",
    "..A....LL....A..",
    ".......AA.......",
])

grid("cannon", [
    "............AA",
    "......LLLLLLAA",
    "...LLLLLLLLLLA",
    "..LLLLLLLLLLLL",
    "...LLLLLLLLLL.",
    ".....LLLLLL...",
    "..KKKKKKKKK...",
    ".KLLLKKKKLLLK.",
    ".KLKLK..KLKLK.",
    ".KLLLK..KLLLK.",
    "..KKK....KKK..",
])

grid("pudding", [
    "....AAAA....",
    "..AAAAAAAA..",
    ".LLLLLLLLLL.",
    "LLALLLLLLLLL",
    "LLALLLLLLLLL",
    "LLLLLLLLLLLL",
    "LLLLLLLLLLLL",
    "KKKKKKKKKKKK",
])

grid("salt", [
    "..LLLLLL..",
    ".LKALKALL.",
    ".LLLLLLLL.",
    "..LLLLLL..",
    ".LLLLLLLL.",
    "LLLLLLLLLL",
    "LKKKKKKKKL",
    "LLLLLLLLLL",
    "LLLLLLLLLL",
    ".LLLLLLLL.",
    "..AA..AA..",
])

grid("icicle", [
    "LLLLLLLLLLLLL",
    "LLLLLLLLLLLLL",
    ".LLLL.LLLL.LL",
    ".LLLL.LLLL.LL",
    "..LLL.LLL..L.",
    "..LLL..LL..L.",
    "...LL..LL....",
    "...LL...L....",
    "...A....A....",
])

grid("ice", [
    "..LLLLLLLLL.",
    ".LLLLLLLLLLL",
    "LLALLLLLLLLL",
    "LLALLLLLLLLL",
    "LLLLLLLLLLLL",
    "LLLLLLLLLLKL",
    "LLLLLLLLLKKL",
    ".LLLLLLLLLLL",
    "..KKKKKKKKK.",
])

grid("tape", [
    "KKKKKKKKKKKKKK",
    "KLLLLLLLLLLLLK",
    "KLKKKLLLLKKKLK",
    "KLKAKLLLLKAKLK",
    "KLKKKLLLLKKKLK",
    "KLLLLLLLLLLLLK",
    "KLLKKKKKKKKLLK",
    "KKKKKKKKKKKKKK",
])

grid("snowball", [
    "...LLLLLL...",
    "..LLLLLLLL..",
    ".LALLLLLLLL.",
    "LLALLLLLLLLL",
    "LLLLLLLLLLLL",
    "LLLLLLLLLLKL",
    ".LLLLLLLLKKL",
    "..LLLLLLLLL.",
    "...LLLLLL...",
    "........A...",
])

grid("thermo", [
    "...LLLL...",
    "...LKKL...",
    "...LKAL...",
    "...LKAL...",
    "...LKAL...",
    "...LKAL...",
    "..LLKAAL..",
    ".LLKAAAAL.",
    ".LLKAAAAL.",
    "..LLAAAL..",
    "...LLLL...",
])

grid("needle", [
    "............AA",
    "...........AA.",
    "..........LL..",
    ".........LL...",
    "........LL....",
    ".......LL.....",
    "......LL......",
    ".....LL.......",
    "....LL........",
    "...LK.........",
    "..KK..........",
    ".KK...........",
])



# ---------------------------------------------------------------- 재작업(검수 1회차)
def _dome(c, cx, cy, r):
    for y in range(16):
        for x in range(16):
            if y <= cy and ((x - cx) / r) ** 2 + ((y - cy) / r) ** 2 <= 1.0:
                c.set(x, y, "L")


@motif("husk", nobevel=True)
def _husk(c):
    _dome(c, 7.5, 12.0, 7.0)
    c.rect(0, 13, 15, 14, "K")
    pts = [(8, 4), (6, 6), (9, 8), (6, 10), (8, 13)]
    for a, b in zip(pts, pts[1:]):
        c.line(a[0], a[1], b[0], b[1], "K")
    for y in range(5, 13):
        if c.get(8, y) == "L":
            c.set(8, y, "A")
    _shade(c)


grid("conch", [
    "LL............",
    "LLLL..........",
    ".LLLLL........",
    ".LLKLLLLL.....",
    "..LLKLLLLLL...",
    "...LKLLLLLLLL.",
    "....LKLLLLLLLL",
    "....LLKLLLLAAL",
    ".....LLKLLLAAL",
    ".....LLLLLLAAL",
    "......LLLLLLL.",
    ".......LLLLL..",
])

@motif("scales", nobevel=True)
def _scales(c):
    for (cy, xs) in ((11.5, (0, 5, 10, 15)), (7.5, (2.5, 7.5, 12.5)), (3.5, (0, 5, 10, 15))):
        for x in xs:
            c.ellipse(x, cy + 1.0, 3.2, 3.2, "K")
            c.ellipse(x, cy + 1.0, 2.2, 2.2, "L")
    for x in (7.5,):
        c.set(round(x), 8, "A")
        c.set(round(x) - 1, 8, "A")


@motif("barnacle", nobevel=True)
def _barnacle(c):
    for (x, top, w) in ((4.0, 5, 3.2), (11.0, 8, 2.8)):
        c.poly([(x - w - 1.5, 14), (x + w + 1.5, 14), (x + w, top), (x - w, top)], "L")
        c.ellipse(x, top, w, 1.6, "K")
        c.ellipse(x, top, w - 1.0, 0.8, "A")
        c.line(x - 1.5, top + 2, x - 2.5, 13, "K")
        c.line(x + 1.5, top + 2, x + 2.5, 13, "K")
    c.rect(0, 14, 15, 15, "K")
    _shade(c)


@motif("logs", nobevel=True)
def _logs(c):
    for (x, y) in ((4.5, 11.0), (11.0, 11.0), (7.8, 5.5)):
        c.ellipse(x, y, 3.6, 3.6, "K")
        c.ellipse(x, y, 2.7, 2.7, "L")
        c.ellipse(x, y, 1.3, 1.3, "K")
    c.set(7, 1, "A")
    c.set(8, 0, "A")
    c.set(8, 1, "A")
    _shade(c)


grid("matchbox", [
    "..A..A..A..A..",
    "..L..L..L..L..",
    "..L..L..L..L..",
    "KKKKKKKKKKKKKK",
    "KLLLLLLLLLLLLK",
    "KLLAAAAAAAALLK",
    "KLLLLLLLLLLLLK",
    "KKKKKKKKKKKKKK",
])


@motif("pepper", nobevel=True)
def _pepper(c):
    n = 24
    for i in range(n + 1):
        t = i / n
        a = math.radians(-20 + 100 * t)
        x = 4.0 + 9.0 * math.sin(a * 1.1 + 0.9) * (1 - 0.15 * t)
        y = 12.5 - 10.0 * math.cos(a * 0.9 + 0.35) * 0.95
        r = 3.2 * (1 - t) + 0.7
        c.ellipse(x, y, r, r, "L")
    c.ellipse(12.0, 3.0, 1.5, 1.5, "A")
    c.rect(11, 0, 12, 1, "A")
    _shade(c)


grid("fist", [
    ".LL.LL.LL.LL.",
    "LLLLLLLLLLLLL",
    "LKLLKLLKLLKLL",
    "LKLLKLLKLLKLL",
    "LLLLLLLLLLLLL",
    "LKKKKKKKKKLLL",
    "LLLLLLLLLLLLL",
    ".LLLLLLLLLLL.",
    "..AAAAAAAAA..",
    "..AAAAAAAAA..",
])


@motif("cube", nobevel=True)
def _cube(c):
    c.poly([(7.5, 0), (15, 4), (7.5, 8), (0, 4)], "L")
    c.poly([(0, 4), (7.5, 8), (7.5, 15), (0, 11)], "S")
    c.poly([(7.5, 8), (15, 4), (15, 11), (7.5, 15)], "A")
    c.line(0, 4, 7, 8, "K")
    c.line(15, 4, 8, 8, "K")
    c.line(7, 8, 7, 14, "K")
    c.set(3, 3, "L")
    c.set(10, 12, "L")


@motif("hydra", nobevel=True)
def _hydra(c):
    for hx in (2.0, 7.5, 13.0):
        hy = 2.5 if hx == 7.5 else 4.0
        c.line(7.5, 14, hx, hy + 2, "L", 2)
    c.ellipse(7.5, 14.0, 4.0, 2.0, "L")
    for hx in (2.0, 7.5, 13.0):
        hy = 2.5 if hx == 7.5 else 4.0
        c.ellipse(hx, hy, 2.5, 2.0, "L")
        c.set(round(hx), round(hy) - 1, "A")
    _shade(c)


@motif("halo", nobevel=True)
def _halo(c):
    c.ellipse(7.5, 2.5, 5.0, 2.0, "A", inner=(3.2, 0.9))
    c.ellipse(7.5, 8.0, 3.0, 3.0, "L")
    c.line(2, 11, 13, 11, "K")
    c.ellipse(7.5, 16.0, 6.0, 4.5, "L")
    _shade(c)


# ---------------------------------------------------------------- 재작업(검수 2회차)
@motif("crowd", nobevel=True)
def _crowd(c):
    for (x, y, r) in ((2.5, 6.5, 1.7), (12.5, 6.5, 1.7), (7.5, 3.5, 2.2)):
        c.ellipse(x, y + r + 3.0, r + 1.6, 3.4, "K")
        c.ellipse(x, y, r + 0.7, r + 0.7, "K")
    for (x, y, r) in ((2.5, 6.5, 1.7), (12.5, 6.5, 1.7), (7.5, 3.5, 2.2)):
        c.ellipse(x, y + r + 3.0, r + 0.8, 2.6, "L")
        c.ellipse(x, y, r, r, "L")
    c.rect(6, 8, 9, 9, "A")
    c.rect(0, 15, 15, 15, "K")


@motif("balls", nobevel=True)
def _balls(c):
    for (x, y) in ((2.5, 11.5), (7.5, 4.0), (12.5, 11.5)):
        c.ellipse(x, y, 2.6, 2.6, "L")
        c.set(round(x) - 1, round(y) - 1, "A")
        c.set(round(x), round(y) - 1, "A")
    for p in ((4, 7), (5, 5), (10, 5), (11, 7)):
        c.set(*p, "A")
    c.line(5, 13, 10, 13, "A")
    _shade(c)


@motif("pincer", nobevel=True)
def _pincer(c):
    c.ellipse(6.5, 9.0, 6.4, 6.0, "L")
    for y in range(16):
        for x in range(16):
            dx, dy = x - 6.5, y - 9.0
            ang = math.degrees(math.atan2(-dy, dx))
            if dx > 0.5 and -2 < ang < 62 and (dx * dx + dy * dy) > 2.0:
                c.set(x, y, ".")
    c.line(6, 9, 13, 5, "K")
    c.line(6, 10, 14, 10, "K")
    c.ellipse(4.5, 9.5, 1.3, 1.3, "A")
    _shade(c)


grid("crane", [
    ".....L.......LL",
    "....LLL.....LLA",
    "...LLLLL....L..",
    "..LLKLLLL...L..",
    ".LLLKLLLLL..L..",
    "LLLLLKLLLLLLL..",
    ".LLLLLLLLLLL...",
    "...LLLLLLLL....",
])


@motif("shellthrow", nobevel=True)
def _shellthrow(c):
    _dome(c, 11.0, 11.0, 6.5)
    for a in (-2.4, -1.9, -1.4, -0.9, -0.4):
        c.line(11, 11, 11 + 6.5 * math.cos(a), 11 + 6.5 * math.sin(a), "K")
    c.rect(4, 12, 15, 13, "K")
    for (x, y, n) in ((0, 3, 4), (0, 6, 6), (0, 9, 3)):
        c.line(x, y, x + n, y, "A")
    c.set(13, 1, "A")
    c.set(14, 0, "A")
    _shade(c)


grid("fork", [
    "A..L..L..A",
    ".A.L..L.A.",
    "...L..L...",
    "...L..L...",
    "...L..L...",
    "...LLLL...",
    "....LL....",
    "....LL....",
    "....LL....",
    "....KK....",
])


@motif("speaker", nobevel=True)
def _speaker(c):
    c.rect(2, 0, 13, 15, "K")
    c.rect(3, 1, 12, 14, "L")
    c.ellipse(7.5, 4.0, 2.0, 2.0, "K")
    c.ellipse(7.5, 4.0, 1.0, 1.0, "A")
    c.ellipse(7.5, 10.0, 3.6, 3.6, "K")
    c.ellipse(7.5, 10.0, 2.4, 2.4, "L")
    c.ellipse(7.5, 10.0, 1.2, 1.2, "A")
    _shade(c)
