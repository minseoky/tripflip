"""모티프 1/3: 피해·방어·회복 계열. K=깊은 선 S=그림자 L=본색 A=강조."""
from glyphcore import grid, motif, Canvas  # noqa: F401

grid("bolt", [
    "......LLLLL",
    ".....LLLLL.",
    "....LLLLL..",
    "...LLLLL...",
    "..LLLLLLLLL",
    ".LLLLLLLLL.",
    "......LLL..",
    ".....LLL...",
    "....LLL....",
    "...LLL.....",
    "...LL......",
    "..LL.......",
    "..L........",
])

grid("blade", [
    "..........LL",
    ".........LLLL",
    "........LLLLK",
    ".......LLLLK.",
    "......LLLLK..",
    ".....LLLLK...",
    "..K.LLLLK....",
    "...KLLLK.....",
    "....KKK......",
    "...KKKKK.....",
    "..KA..KKK....",
    ".KAA...KK....",
    "..K..........",
])

grid("dart", [
    "............LL.",
    "...........LLLL",
    "..........LLLL.",
    ".........LLLL..",
    "........LLLL...",
    ".......LLLL....",
    "......LLLL.....",
    ".A...LLLL......",
    "AAA.LLLL.......",
    ".AAA.LL........",
    "..AAA..........",
    "...AA..........",
])

grid("hammer", [
    ".LLLLLLLLLL.",
    "LLLLLLLLLLLS",
    "LKKKKKKKKKLS",
    "LLLLLLLLLLLS",
    "LLLLLLLLLLLS",
    ".SSSSSSSSSS.",
    "....LLLL....",
    "....LLLS....",
    "....LLLS....",
    "....LLLS....",
    "....LLLS....",
    "....KKKK....",
    "....LLLS....",
])

grid("thorn", [
    ".......L.......",
    ".......L.......",
    "..L....L....L..",
    "...L..LLL..L...",
    "....L.LLL.L....",
    ".....LLLLL.....",
    "LLLLLLLLLLLLLLL",
    ".....LLLLL.....",
    "....L.LLL.L....",
    "...L..LLL..L...",
    "..L....L....L..",
    ".......L.......",
    ".......L.......",
])

grid("bomb", [
    "..........A.A.",
    ".........A.A..",
    "........KAA...",
    "......KK......",
    "....LLLLL.....",
    "...LLLLLLL....",
    "..LLLLLLLLL...",
    "..LLKLLLLLL...",
    "..LKLLLLLLS...",
    "..LLLLLLLLS...",
    "..LLLLLLLSS...",
    "...LLLLLSS....",
    "....SSSSS.....",
])

grid("flame", [
    ".......A.......",
    ".......AA......",
    "......AAA......",
    "......AALA.....",
    ".....AALLA..A..",
    "..A..ALLLLA.A..",
    "..AA.ALLLLLAA..",
    "..AALALLLLLLA..",
    "...ALLLLLLLLA..",
    "...ALLLLKLLLA..",
    "....ALLLKKLLA..",
    "....AALLKKLA...",
    ".....AALLLAA...",
    "......AAAAA....",
])

grid("shield", [
    "LLLLLLLLLLLL",
    "LLLLLKKLLLLS",
    "LLLLLKKLLLLS",
    "LKKKKKKKKKKS",
    "LKKKKKKKKKKS",
    "LLLLLKKLLLLS",
    "LLLLLKKLLLLS",
    ".LLLLKKLLLS.",
    ".LLLLKKLLLS.",
    "..LLLKKLLS..",
    "...LLKKLS...",
    "....LKKS....",
    ".....SS.....",
])

grid("shell", [
    "....LLLLLL....",
    "..LLLKLLKLLL..",
    ".LLLLKLLKLLLL.",
    ".LLLLKLLKLLLS.",
    "LKKKKKKKKKKKKS",
    "LLLLKLLLLKLLLS",
    "LLLLKLLLLKLLLS",
    "LLLKLLLLLLKLLS",
    "LKKKKKKKKKKKKS",
    ".SSSSSSSSSSSS.",
    "..KKKKKKKKKK..",
])

grid("wall", [
    "LLLLLKLLLLLLLK",
    "LLLLLKLLLLLLLK",
    "KKKKKKKKKKKKKK",
    "LLLKLLLLLLKLLL",
    "LLLKLLLLLLKLLL",
    "KKKKKKKKKKKKKK",
    "LLLLLKLLLLLLLK",
    "LLLLLKLLLLLLLK",
    "KKKKKKKKKKKKKK",
    "LLLKLLLLLLKLLL",
    "LLLKLLLLLLKLLL",
    "SSSSSSSSSSSSSS",
])

grid("vault", [
    "KKKKKKKKKKKKKK",
    "KLLLLLLLLLLLLK",
    "KLLLLLLLLLLLLK",
    "KLLLLKKKKLLLLK",
    "KLLLKLLLLKLLLK",
    "KLLLKLLALKLLLK",
    "KLLLKLLLLKLLLK",
    "KLLLLKKKKLLLLK",
    "KLLLLLLLLLLLLK",
    "KSSSSSSSSSSSSK",
    "KKKKKKKKKKKKKK",
    ".KK........KK.",
])

@motif("bubble", nobevel=True)
def _bubble(c):
    c.ellipse(7.5, 7.5, 6.5, 6.5, "L", inner=(5.5, 5.5))
    c.ellipse(7.5, 7.5, 5.5, 5.5, "S", inner=(4.5, 4.5))
    for p in ((4, 4), (5, 3), (3, 5), (4, 3), (3, 4)):
        c.set(*p, "A")
    c.set(9, 11, "L")
    c.set(10, 10, "L")

grid("heart", [
    "..LLLL...LLLL..",
    ".LLLLLL.LLLLLL.",
    "LLLALLLLLLLLLLS",
    "LLALLLLLLLLLLLS",
    "LLLLLLLLLLLLLLS",
    "LLLLLLLLLLLLLLS",
    ".LLLLLLLLLLLLS.",
    "..LLLLLLLLLLS..",
    "...LLLLLLLLS...",
    "....LLLLLLS....",
    ".....LLLLS.....",
    "......LLS......",
    ".......S.......",
])

grid("leaf", [
    "........LLLL",
    "......LLLLLLL",
    "....LLLLLLLLS",
    "...LLLLKLLLLS",
    "..LLLLKLLLLS.",
    "..LLLKKLLLS..",
    ".LLLKLKLLS...",
    ".LLKLLLLS....",
    "LLKLLLSS.....",
    "LKKSSS.......",
    "KK...........",
    "K............",
])

grid("clover", [
    "..LLL..LLL..",
    ".LLLLLLLLLL.",
    ".LLLKLLKLLL.",
    ".LLLLLLLLLL.",
    "..LLLLLLLL..",
    "..LLLLLLLL..",
    ".LLLLLLLLLL.",
    ".LLLKLLKLLL.",
    ".LLLLLLLLLL.",
    "..LLL.KLLL..",
    ".......K....",
    "......K.....",
    ".....K......",
])

grid("star", [
    ".......L.......",
    ".......L.......",
    "......LLL......",
    "......LLL......",
    "LLLLLLLLLLLLLLL",
    ".LLLLLLLLLLLLS.",
    "..LLLLLLLLLLS..",
    "...LLLLLLLLS...",
    "....LLLLLLS....",
    "....LLLSLLS....",
    "...LLLS.SLLS...",
    "...LLS...SLS...",
    "..LLS.....SS...",
])

grid("sun", [
    ".......K.......",
    "..K....L....K..",
    "...K.......K...",
    "....SLLLLLS....",
    "...SLLLLLLLS...",
    "K.LLLLLLLLLLL.K",
    "..LLLLLLLLLLL..",
    "KLLLLLLALLLLLLK",
    "..LLLLLLLLLLL..",
    "K.LLLLLLLLLLL.K",
    "...SLLLLLLLS...",
    "....SLLLLLS....",
    "...K.......K...",
    "..K....L....K..",
    ".......K.......",
])
