"""모티프 3/3: 소품·상태·기타."""
import math

from glyphcore import grid, motif, Canvas  # noqa: F401


def _edge_shadow(c, ch="L", to="S"):
    for y in range(16):
        for x in range(16):
            if c.get(x, y) == ch and (c.get(x + 1, y + 1) == "." or c.get(x, y + 1) == "." or c.get(x + 1, y) == "."):
                c.set(x, y, to)


grid("bell", [
    "......KK......",
    ".....LLLL.....",
    "....LLLLLL....",
    "...LLLLLLLL...",
    "...LLLLLLLLS..",
    "..LLLLLLLLLS..",
    "..LLLLLLLLLS..",
    ".LLLLLLLLLLLS.",
    "LLLLLLLLLLLLLS",
    "SSSSSSSSSSSSSS",
    ".....AAAA.....",
    "......AA......",
])

grid("feather", [
    "..........LLL",
    "........LLLLL",
    "......LLLLLLS",
    "....LLLLLLLLS",
    "...LLLLLLKLS.",
    "..LLLLLLKLLS.",
    ".LLLLLLKLLS..",
    ".LLLLLKLLLS..",
    "LLLLLKLLSS...",
    "LLLLKLSS.....",
    "LLKKSS.......",
    "KKS..........",
    "K............",
])

grid("seed", [
    "...LL...LL...",
    "..LLLL.LLLL..",
    "..LLLLLLLLS..",
    "...LLLLLLS...",
    ".....LLS.....",
    "......K......",
    "......K......",
    ".....SSS.....",
    "...AAAAAAA...",
    "..AAAAAAAAA..",
    "..SSSSSSSSS..",
])

grid("prism", [
    ".......L.......",
    "......LLL......",
    ".....LLLLL.....",
    "A...LLLKLLL....",
    ".AA.LLKKLLLS...",
    "..AALLKKKLLS...",
    "...LLKKLKLLLS.L",
    "..LLKLLLLKLLS.L",
    ".LLLLLLLLLLLLSL",
    "LLLLLLLLLLLLLLS",
    "SSSSSSSSSSSSSS.",
])


@motif("kaleido", nobevel=True)
def _kaleido(c):
    cx = cy = 7.5
    for k in range(8):
        a = math.radians(45 * k)
        a2 = math.radians(45 * k + 22.5)
        pts = [(cx, cy), (cx + 7.4 * math.cos(a - 0.30), cy + 7.4 * math.sin(a - 0.30)),
               (cx + 7.4 * math.cos(a + 0.30), cy + 7.4 * math.sin(a + 0.30))]
        c.poly(pts, "L" if k % 2 == 0 else "A")
    c.ellipse(cx, cy, 2.7, 2.7, "K")
    c.ellipse(cx, cy, 1.4, 1.4, "L")


grid("crack", [
    "......LL......",
    ".....LLK......",
    "....LLK.......",
    "...LLK...LL...",
    "...LKK..LLK...",
    "....LLKLLK....",
    ".....LLLK.....",
    "...LLLLLLL....",
    "..LLK..LLLK...",
    "..LK....LLLK..",
    "........LKKK..",
    ".........K....",
])

grid("glitch", [
    "LLLLLLLL........",
    "LLLLLLLL........",
    "........AAAAAAAA",
    "........AAAAAAAA",
    "..LLLLLLLLLL....",
    "..LLLLLLLLLL....",
    "AAAA............",
    "AAAA....LLLLLLLL",
    "....LLLL........",
    "....LLLL..AAAAAA",
    "LLLLLLLL........",
    "..........AAAA..",
])

grid("ufo", [
    ".....KKKK.....",
    "....KAAAAK....",
    "...KAALAAAK...",
    "..KLLLLLLLLK..",
    "LLLLLLLLLLLLLS",
    "LKLLKLLKLLKLLS",
    "LLLLLLLLLLLLLS",
    ".SSSSSSSSSSSS.",
    "...A..A..A....",
    "..A..A..A..A..",
])

grid("snake", [
    "......LLLLL.....",
    ".....LLKLLLL....",
    ".....LLLLLLL....",
    "......LLLLLLA...",
    "...........LLL..",
    "....LLLLLLLLL...",
    "...LLLLLLLLL....",
    "..LLLL..........",
    "..LLLLLLLLLL....",
    "...LLLLLLLLLL...",
    "...........LLL..",
    "..LLLLLLLLLLL...",
    "...LLLLLLLLL....",
])

grid("drum", [
    ".LLLLLLLLLL.",
    "LLLLLLLLLLLL",
    "LLLLLLLLLLLS",
    ".SSSSSSSSSS.",
    "LKLKLKLKLKLK",
    "LLKLKLKLKLKL",
    "LKLKLKLKLKLK",
    "LLLLLLLLLLLS",
    ".SSSSSSSSSS.",
])

@motif("lollipop", nobevel=True)
def _lolli(c):
    c.ellipse(5.5, 5.5, 5.4, 5.4, "A")
    c.ellipse(5.5, 5.5, 3.6, 3.6, "L", inner=(2.2, 2.2))
    c.ellipse(5.5, 5.5, 1.2, 1.2, "L")
    c.line(9, 9, 14, 14, "L", 2)
    for y in range(16):
        for x in range(16):
            if c.get(x, y) == "L" and x + y > 14 and c.get(x + 1, y + 1) == ".":
                c.set(x, y, "S")


@motif("cookie", nobevel=True)
def _cookie(c):
    c.poly([(0.5, 4.5), (14.5, 4.5), (7.5, 14.5)], "L")
    c.poly([(0.5, 4.5), (14.5, 4.5), (7.5, 14.5)], "L")
    c.ellipse(4.5, 5.0, 4.5, 4.5, "L")
    c.ellipse(10.5, 5.0, 4.5, 4.5, "L")
    c.line(7, 3, 7, 12, "S")
    c.line(8, 3, 8, 12, "S")
    c.rect(6, 8, 9, 9, "A")
    _edge_shadow(c)


grid("lever", [
    ".....LL.....",
    "....LLLL....",
    "....LLLL....",
    ".....LL.....",
    ".....KK.....",
    ".....KK.....",
    ".....KK.....",
    ".....KK.....",
    "..SSSSSSSS..",
    ".LLLLLLLLLL.",
    ".LLLLAALLLL.",
    ".SSSSSSSSSS.",
])

grid("anvil", [
    "LLLLLLLLLLLLLLL",
    "LLLLLLLLLLLLLLS",
    ".LLLLLLLLLLLSSS",
    "...LLLLLLLLS...",
    "....LLLLLLS....",
    "....LLLLLLS....",
    "...LLLLLLLLS...",
    "..LLLLLLLLLLS..",
    "..SSSSSSSSSSS..",
])

grid("arrow_up", [
    ".......LL.......",
    "......LLLL......",
    ".....LLLLLL.....",
    "....LLLLLLLL....",
    "...LLLLLLLLLL...",
    "......LLLL......",
    "......LLLL......",
    "......LLLL......",
    "......LLLL......",
    "......LLLS......",
])

grid("arrow_down", [
    "......LLLL......",
    "......LLLL......",
    "......LLLL......",
    "......LLLL......",
    "...LLLLLLLLLL...",
    "....LLLLLLLL....",
    ".....LLLLLL.....",
    "......LLLL......",
    ".......LL.......",
])

grid("bean", [
    "....LLLLL.....",
    "..LLLLLLLLL...",
    ".LLLLLLLLLLL..",
    "LLLLLLLLLLLLL.",
    "LLLLLLLLLLLLLS",
    "LLLLLLLLLLLLLS",
    ".LLLLLSLLLLLS.",
    "..LLLLS..LLS..",
    "...SSSS..SS...",
])

grid("horn", [
    "..........LL..",
    "........LLLLLA",
    "......LLLLLLAA",
    "....LLLLLLLLLA",
    "..LLLLLLLLLLLL",
    "LLLLLLLLLLLLLS",
    "LLLLLLLLLLLLS.",
    "KLLLLLLLLLS...",
    "KKSSSSSSS.....",
    ".KK...........",
])

@motif("bead", nobevel=True)
def _bead(c):
    c.ellipse(7.5, 7.5, 6.3, 6.3, "S")
    c.ellipse(6.8, 6.8, 5.6, 5.6, "L")
    c.ellipse(6.4, 6.4, 3.8, 3.8, "A")
    c.set(5, 5, "L"); c.set(4, 6, "L"); c.set(6, 4, "L")
    c.rect(11, 11, 12, 12, "S")


grid("pill", [
    "..LLLLLLLLLLLL..",
    ".LLLLLLAAAAAAAA.",
    "LLLLLLLAAAAAAAAA",
    "LLLLLLLAAAAAAAAA",
    ".SSSSSSAAAAAAAA.",
    "...SSSSAAAAAA...",
])

@motif("lens", nobevel=True)
def _lens(c):
    c.ellipse(6.0, 6.0, 5.8, 5.8, "K")
    c.ellipse(6.0, 6.0, 4.6, 4.6, "L")
    c.line(3, 4, 5, 2, "A"); c.set(3, 5, "A")
    c.set(8, 8, "S"); c.set(8, 9, "S"); c.set(9, 8, "S")
    c.line(10, 10, 14, 14, "K", 2)


grid("worm", [
    "........LLLL.....",
    ".......LLKLLL....",
    ".......LLLLLLA...",
    "...LLL..LLLLL....",
    "..LLLLL...LLL....",
    "..LLLLLL..LL.....",
    "...LLLLLLLLL.....",
    "....LLLLLLL......",
    ".....SSSS........",
])

grid("gum", [
    "...LLLLLL.....",
    "..LLLLLLLL....",
    ".LLLLLLLLLLL..",
    "LLLALLLLLLLLL.",
    "LLALLLLLLLLLLS",
    "LLLLLLLLLLLLLS",
    ".LLLLLLLLLLLS.",
    "..LLLLLLLLS...",
    "..L.LLLLLLS...",
    "..L..LL..SS...",
    "..S..LS.......",
])

@motif("target", nobevel=True)
def _target(c):
    c.ellipse(7.5, 7.5, 7.3, 7.3, "L")
    c.ellipse(7.5, 7.5, 7.3, 7.3, "K", inner=(6.3, 6.3))
    c.ellipse(7.5, 7.5, 5.0, 5.0, "A", inner=(3.2, 3.2))
    c.ellipse(7.5, 7.5, 1.8, 1.8, "A")
    c.line(7, 0, 7, 3, "K"); c.line(8, 0, 8, 3, "K")
    c.line(7, 12, 7, 15, "K"); c.line(8, 12, 8, 15, "K")
    c.line(0, 7, 3, 7, "K"); c.line(0, 8, 3, 8, "K")
    c.line(12, 7, 15, 7, "K"); c.line(12, 8, 15, 8, "K")

grid("glove", [
    "...L.L.L....",
    "..LLLLLLL...",
    "..LLLLLLLL..",
    ".LLLLLLLLLL.",
    ".LLLLLLLLLLS",
    "LLLLLLLLLLLS",
    "LLLLLLLLLLS.",
    ".LLLLLLLLS..",
    "..KKKKKKK...",
    "..AAAAAAA...",
    "..AAAAAAA...",
])

grid("cup", [
    ".....A..A.....",
    "......A..A....",
    ".....A..A.....",
    "LLLLLLLLLLLL..",
    "LLLLLLLLLLLLLL",
    "LLLLLLLLLLLLLL",
    "LLLLLLLLLLLL.L",
    "LLLLLLLLLLLL.L",
    ".LLLLLLLLLLLLL",
    "..LLLLLLLLLL..",
    ".SSSSSSSSSSSS.",
])


@motif("void", nobevel=True)
def _void(c):
    c.ellipse(7.5, 7.5, 7.4, 7.4, "L", inner=(6.2, 6.2))
    c.ellipse(7.5, 7.5, 5.4, 5.4, "S", inner=(4.4, 4.4))
    c.ellipse(7.5, 7.5, 3.4, 3.4, "K")
    c.set(1, 7, "A"); c.set(14, 8, "A"); c.set(7, 1, "A"); c.set(8, 14, "A")
    c.set(6, 6, "S")


grid("phoenix", [
    "L.....A.....L",
    "LL...AAA...LL",
    "LLL.AAAAA.LLL",
    "LLLLAAAAALLLL",
    ".LLLLAAALLLL.",
    "..LLLLLLLLL..",
    "...LLLKLLL...",
    "....LLLLL....",
    ".....LLL.....",
    "....L.A.L....",
    "...L..A..L...",
])


@motif("dice", nobevel=True)
def _dice(c):
    c.rect(1, 1, 14, 14, "L")
    c.rect(1, 1, 14, 1, "L")
    for x in range(16):
        c.set(x, 15, ".")
    for i in range(1, 15):
        c.set(14, i, "S"); c.set(i, 14, "S")
    c.rect(1, 1, 1, 14, "L")
    for (x, y) in ((4, 4), (10, 4), (7, 7), (4, 10), (10, 10)):
        c.rect(x, y, x + 1, y + 1, "K")
    c.rect(7, 7, 8, 8, "A")
    # 모서리 둥글게
    for p in ((1, 1), (14, 1), (1, 14), (14, 14)):
        c.set(*p, ".")


@motif("coin", nobevel=True)
def _coin(c):
    c.ellipse(7.5, 7.5, 7.0, 7.0, "S")
    c.ellipse(7.0, 7.0, 6.4, 6.4, "L")
    c.ellipse(7.0, 7.0, 4.4, 4.4, "S", inner=(3.6, 3.6))
    c.line(7, 4, 7, 10, "A"); c.line(8, 4, 8, 10, "A")
    c.line(5, 6, 6, 6, "A"); c.line(5, 9, 10, 9, "A")


@motif("sparkle", nobevel=True)
def _sparkle(c):
    def four(cx, cy, r, col="L"):
        for i in range(-r, r + 1):
            c.set(cx + i, cy, col)
            c.set(cx, cy + i, col)
        c.set(cx - 1, cy - 1, col) if r > 3 else None
        c.set(cx + 1, cy - 1, col) if r > 3 else None
        c.set(cx - 1, cy + 1, col) if r > 3 else None
        c.set(cx + 1, cy + 1, col) if r > 3 else None
    four(7, 7, 6)
    four(13, 2, 2, "A")
    four(2, 13, 2, "A")
    c.set(7, 7, "A")
    c.rect(6, 6, 8, 8, "L")
    c.set(7, 7, "A")
