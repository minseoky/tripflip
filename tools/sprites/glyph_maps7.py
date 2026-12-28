"""모티프 7: A7 직업 코인용 글리프. K 선 · S 그림자 · L 본색 · A 강조."""
from glyphcore import grid, motif, Canvas  # noqa: F401

# 실패(실 감긴 실타래) — 위아래 테 + 감긴 실(A) + 오른쪽으로 늘어진 실 끝
grid("thread", [
    "..KKKKKKKKKK...",
    ".KLLLLLLLLLLK..",
    "..KKKKKKKKKK...",
    "...AAAAAAAA....",
    "...AKAKAKAKAAA.",
    "...AAAAAAAA..A.",
    "...AKAKAKAK..A.",
    "...AAAAAAAA.AA.",
    "..KKKKKKKKKKA..",
    ".KLLLLLLLLLLK..",
    "..KKKKKKKKKK...",
])

# 팽이 — 손잡이 + 넓은 몸통 + 뾰족한 끝, 몸통 줄무늬(A)
grid("top", [
    ".......LL.......",
    ".......LL.......",
    "...LLLLLLLLLL...",
    "..LLLLLLLLLLLL..",
    ".LLLLLLLLLLLLLL.",
    ".AAAAAAAAAAAAAA.",
    "..LLLLLLLLLLLL..",
    "...LLLLLLLLLL...",
    "....KLLLLLLK....",
    ".....KLLLLK.....",
    "......KLLK......",
    ".......KK.......",
])
