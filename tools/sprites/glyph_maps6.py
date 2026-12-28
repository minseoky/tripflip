"""모티프 6/6: A6 저주 재설계 코인용 글리프. K 선 · S 그림자 · L 본색 · A 강조."""
from glyphcore import grid, motif, Canvas  # noqa: F401

# 구멍 숭숭 난 천/동전 (좀먹은 구멍)
grid("holes", [
    ".LLLLLLLLLL.",
    "LLLLLKKLLLLL",
    "LLKKLKKLLLLL",
    "LLKKLLLLLKKL",
    "LLLLLLLKLKKL",
    "LKKLLLKKLLLL",
    "LKKLLLKKLLKL",
    "LLLLLLLLLLKK",
    "LLLKKLLLLLLL",
    ".LLKKLLLLLL.",
])

# 장부(책) — 겉표지 + 책갈피 끈
grid("ledger", [
    "KKKKKKKKKK.",
    "KLLLLLLLLLK",
    "KLAAAAAALLK",
    "KLLLLLLLLLK",
    "KLKKKKKLLLK",
    "KLLLLLLLLLK",
    "KLKKKKLLLLK",
    "KLLLLLLLLLK",
    "KLLLLLLLALK",
    "KKKKKKKKAKK",
    "........A..",
])

# 고지서 — 접힌 모서리 + 줄 + 도장
grid("bill", [
    "KKKKKKKKK..",
    "KLLLLLLLKK.",
    "KLAAAAALLKK",
    "KLLLLLLLLLK",
    "KLKKKKKKLLK",
    "KLLLLLLLLLK",
    "KLKKKKLLLLK",
    "KLLLLLLAALK",
    "KLLLLLLAALK",
    "KKKKKKKKKKK",
])

# 거머리
@motif("leech")
def _leech(c):
    for (x, y) in ((2, 12), (3, 12), (4, 11), (5, 10), (6, 9), (7, 8), (8, 7), (9, 6), (10, 5), (11, 4)):
        c.rect(x, y - 1, x + 1, y + 1, "L")
    c.rect(11, 3, 13, 5, "L")
    c.set(12, 4, "K")
    c.set(14, 3, "A")
    c.set(14, 5, "A")
    for (x, y) in ((4, 11), (6, 9), (8, 7)):
        c.set(x, y, "K")
    c.set(1, 13, "A")
    c.set(2, 14, "A")

# 도장(스탬프)
grid("stamp", [
    "....KKKK....",
    "...KLLLLK...",
    "...KLLLLK...",
    "....KLLK....",
    "....KLLK....",
    ".KKKKLLKKKK.",
    "KLLLLLLLLLLK",
    "KLLLLLLLLLLK",
    "KKKKKKKKKKKK",
    "AAAAAAAAAAAA",
])

# 곰팡이 — 번지는 얼룩 + 포자 점
grid("mold", [
    "...LLL......A",
    ".LLLLLLL.LL..",
    "LLLKLLLLLLLL.",
    "LLLLLLLKLLLL.",
    ".LLLLLLLLLL..",
    "..LLKLLLL.A..",
    ".A.LLLLLLLL..",
    "...LLLLKLLLL.",
    "..A.LLLLLLL..",
    ".....LLL.....",
])

# 이빨(턱) — 윗니·아랫니 맞물림
grid("teeth", [
    "KKKKKKKKKKKK",
    "KLKLLKLLKLLK",
    "KLKLLKLLKLLK",
    ".KLKKLKKLKK.",
    "AAAAAAAAAAAA",
    ".KLKKLKKLKK.",
    "KLKLLKLLKLLK",
    "KLKLLKLLKLLK",
    "KKKKKKKKKKKK",
])

# 박수 — 맞부딪친 두 손 + 충격선
grid("hands", [
    "A.....A.....A",
    ".A....A....A.",
    "..A...A...A..",
    "...LLL.LLL...",
    "..LLLLLLLLL..",
    "..LLLKLKLLL..",
    "..LLLLLLLLL..",
    "...LLLLLLL...",
    "....LLLLL....",
    ".....LLL.....",
])

# 재 더미 — 봉긋한 잿더미 + 날리는 재
grid("ashpile", [
    "......A.A....",
    ".....A....A..",
    "......LL.....",
    ".....LLLL....",
    "....LLLLLL...",
    "...LLKLLLLL..",
    "..LLLLLLKLLL.",
    ".LLLLLKLLLLLL",
    "LLLLLLLLLKLLL",
    "KKKKKKKKKKKKK",
])

# 붕대(상처) — 비스듬한 붕대 + 십자
grid("bandage", [
    "......KKKK...",
    ".....KLLLLK..",
    "....KLLLLKK..",
    "...KLLLKLKK..",
    "..KLLKLLLK...",
    ".KLLLKKLKK...",
    ".KLLLLLLK....",
    "KLKLLLLK.....",
    "KLLKLLK......",
    ".KKAAKK......",
])

# 여러 눈 — 한 덩어리 눈알 셋
grid("eyes", [
    "..KKKK......KKK.",
    ".KLLLLK....KLLLK",
    "KLLKKLLK..KLKKLK",
    "KLLKAKLK..KLLALK",
    ".KLLLLK....KLLK.",
    "..KKKK..KKK.KK..",
    "......KLLLLLK...",
    ".....KLLKKLLLK..",
    ".....KLLKAKLLK..",
    "......KLLLLLK...",
    ".......KKKK.....",
])

# 그림자 사람 — 머리·어깨 실루엣 + 눈 두 점
grid("silhouette", [
    "....KKKK....",
    "...KLLLLK...",
    "...KLALAK...",
    "...KLLLLK...",
    "....KLLK....",
    "..KKLLLLKK..",
    ".KLLLLLLLLK.",
    "KLLLLLLLLLLK",
    "KLLLLLLLLLLK",
    "KKKKKKKKKKKK",
])

# 빗자루
grid("broom", [
    "..........LL",
    ".........LLK",
    "........LLK.",
    ".......LLK..",
    "......LLK...",
    "....AAAA....",
    "...ALALALA..",
    "..ALALALALA.",
    "..ALALALALA.",
    "...AA.AA.A..",
])

# 절구 + 공이
grid("mortar", [
    "......LL....",
    ".....LLK....",
    "....LLK.....",
    "...LLK......",
    "..LLK.......",
    "KKKKKKKKKKK.",
    "KLLLLLLLLLK.",
    ".KLLLLLLLK..",
    ".KLLLKLLLK..",
    "..KLLLLLK...",
    "..KKKKKKK...",
    ".KKAAAAAKK..",
])

# 항아리(유골함)
grid("urn", [
    "..KKKKKKKK..",
    "..KLLLLLLK..",
    "...KLLLLK...",
    "..KLLLLLLK..",
    ".KLLLLLLLLK.",
    "KLLAAAAAALLK",
    "KLLLLLLLLLLK",
    "KLLLLLLLLLLK",
    ".KLLLLLLLLK.",
    "..KLLLLLLK..",
    "...KKKKKK...",
])

# 희생양 인형(염소 머리 + 뿔)
grid("goat", [
    "LL........LL",
    "LLL......LLL",
    ".LLL....LLL.",
    "..LLLLLLLL..",
    "..LLLLLLLL..",
    ".LLKLLLLKLL.",
    "LL.LLLLLL.LL",
    "...LLLLLL...",
    "....LKKL....",
    "....AAAA....",
    ".....AA.....",
])
