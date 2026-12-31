"""유물 아이콘 24×24 — 시작 6 + 일반 38 (GDD §7.6). 정본 스크립트: python3 tools/sprites/relics_a.py"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from draw import *  # noqa

R = {}


def reg(f):
    R[f.__name__[2:]] = f
    return f


def C():
    return Canvas(24)


# ---------------------------------------------------------------- 시작 6
@reg
def r_lucky_antenna():
    c = C()
    band = ring(11.5, 23, 10.5, 8) & rect(0, 0, 23, 21)
    c.shade(band, RAMP['vio'], hl=1, sh=1)
    # 별 끝 안테나 둘(글림 스프라이트와 같은 모양: 가는 줄기 + 금별, 왼별이 크고 오른별이 작다)
    c.stroke((9, 13), (6, 8), 20)
    c.stroke((14, 13), (17, 8), 20)
    left = pts((6, 2), (5, 3), (6, 3), (7, 3), (4, 4), (5, 4), (6, 4), (7, 4), (8, 4), (5, 5), (6, 5), (7, 5), (6, 6))
    right = pts((17, 5), (16, 6), (17, 6), (18, 6), (17, 7))
    c.fill(left, 27)
    c.fill(right, 27)
    c.dots([(6, 3, 28), (5, 4, 28), (6, 6, 26), (17, 6, 28), (17, 7, 26)])
    return c


@reg
def r_spore_cap():
    c = C()
    stem = rrect(9, 13, 14, 21, 1)
    c.shade(stem, RAMP['mau'], hl=1, sh=1)
    cap = ell(11.5, 12, 10, 8) & rect(0, 0, 23, 14)
    c.shade(cap, RAMP['mag'], hl=2, sh=2)
    for x, y in ((6, 9), (11, 6), (16, 9), (10, 11), (14, 12)):
        c.fill(disc(x, y, 1.2), 31)
    c.fill(rect(2, 15, 21, 15), 7)
    c.dots([(4, 3, 18), (19, 4, 18), (21, 8, 17), (2, 6, 17)])
    return c


@reg
def r_chitin_plate():
    c = C()
    body = poly([(11.5, 1), (20, 4), (20, 13), (11.5, 22), (3, 13), (3, 4)])
    c.shade(body, RAMP['org'], hl=2, sh=2)
    for y in (6, 10, 14):
        w = 8 - (y - 6) // 2
        c.hline(11 - w + 4, 12 + w - 4, y, 22)
    c.vline(11, 3, 19, 22); c.vline(12, 3, 19, 22)
    c.dot(6, 5, 25); c.dot(7, 4, 25)
    return c


@reg
def r_eel_coil():
    c = C()
    path = [(4, 3), (18, 3), (18, 9), (6, 9), (6, 15), (18, 15), (18, 21)]
    body = np.zeros((24, 24), bool)
    for a, b in zip(path, path[1:]):
        body |= line(a, b, 3)
    c.shade(body, RAMP['cyn'], hl=1, sh=1)
    c.fill(disc(4, 3, 2.3), 12)
    c.fill(rect(3, 2, 4, 3), 31); c.dot(4, 3, 6)
    for x, y in ((9, 6), (12, 12), (11, 18)):
        c.dot(x, y, 27)
    c.fill(poly([(20, 17), (22, 17), (21, 20), (23, 20), (19, 23)]) & rect(0, 0, 22, 22), 27)
    return c


@reg
def r_void_pupil():
    c = C()
    eye = poly([(1, 11.5), (6, 5), (11.5, 3), (17, 5), (22, 11.5), (17, 18), (11.5, 20), (6, 18)])
    c.shade(eye, [29, 31, 31, 31], hl=0, sh=1)
    c.fill(disc(11.5, 11.5, 6), 19)
    c.fill(disc(11.5, 11.5, 6) & ~disc(10.5, 10.5, 5), 4)
    c.fill(disc(12, 12, 3.5), 0)
    c.dot(9, 8, 31); c.dot(10, 8, 31); c.dot(9, 9, 31)
    c.dot(2, 11, 20) ; c.dot(21, 11, 20)
    return c


@reg
def r_twin_bell():
    c = C()
    for cx in (6, 17):
        b = poly([(cx, 4), (cx + 2, 5), (cx + 3, 11), (cx + 5, 15), (cx - 5, 15), (cx - 3, 11), (cx - 2, 5)])
        c.shade(b, RAMP['yel'], hl=2, sh=1)
        c.fill(rect(cx - 5, 15, cx + 4, 15), 22)
        c.fill(disc(cx - 0.5, 18, 1.8), 26)
        c.fill(rect(cx - 1, 2, cx, 3), 26)
    return c


# ---------------------------------------------------------------- 일반
@reg
def r_insurance():
    c = C()
    paper = rect(3, 2, 19, 21)
    c.shade(paper, [28, 28, 28, 31], hl=0, sh=0)
    c.fill(paper, 28)
    c.fill(rect(19, 3, 19, 21), 25)
    c.fill(rect(4, 21, 19, 21), 25)
    for y in (5, 8, 11):
        c.hline(5, 14 - (y == 11) * 4, y, 30)
    seal = disc(15, 16, 4)
    c.shade(seal, RAMP['mag'], hl=1, sh=1)
    c.fill(poly([(12, 19), (14, 23), (15, 20)]) & rect(0, 0, 23, 22), 8)
    c.fill(poly([(16, 20), (18, 23), (19, 19)]) & rect(0, 0, 23, 22), 7)
    c.fill(rect(14, 14, 16, 17), 28); c.fill(rect(13, 15, 17, 16), 28)
    return c


@reg
def r_chill_stone():
    c = C()
    stone = poly([(5, 8), (11, 4), (18, 6), (21, 13), (18, 20), (8, 21), (3, 15)])
    c.shade(stone, RAMP['mau'], hl=2, sh=2)
    ice = poly([(9, 12), (12, 5), (15, 12), (12, 20)])
    c.shade(ice & stone, RAMP['cyn'], hl=1, sh=1)
    c.dot(11, 9, 14); c.dot(11, 10, 14)
    c.dots([(4, 3, 14), (3, 4, 14), (4, 4, 14), (5, 4, 14), (4, 5, 14)])
    return c


@reg
def r_hot_sauce():
    c = C()
    bottle = rrect(7, 8, 16, 21, 1) | rect(9, 4, 14, 8)
    c.shade(bottle, RAMP['org'], hl=1, sh=2)
    c.shade(rect(9, 1, 14, 4), RAMP['mag'], hl=1, sh=1)
    c.fill(rect(7, 12, 16, 18), 28)
    flame = poly([(11.5, 12), (14, 15), (13, 18), (10, 18), (9, 15)])
    c.fill(flame, 23)
    c.fill(poly([(11.5, 15), (12.5, 17), (10.5, 17)]), 27)
    c.fill(rect(7, 12, 16, 12), 22)
    return c


@reg
def r_weighted_coin():
    c = C()
    coin = disc(11.5, 7, 6.5)
    c.shade(coin, RAMP['yel'], hl=2, sh=2)
    c.fill(ring(11.5, 7, 4, 3), 22)
    c.fill(rect(10, 6, 13, 8), 22)
    c.vline(11, 13, 14, 30)
    c.fill(ring(11.5, 15.5, 2, 1) & rect(0, 13, 23, 23), 31)
    w = poly([(5, 22), (7, 17), (16, 17), (18, 22)])
    c.shade(w, RAMP['mau'], hl=1, sh=2)
    c.fill(rect(9, 19, 14, 20), 29)
    return c


@reg
def r_tails_charm():
    c = C()
    cord = ring(11.5, 4.5, 3.5, 2) & rect(0, 0, 23, 5)
    c.fill(cord, 27)
    medal = disc(11.5, 12, 7.5)
    c.shade(medal, RAMP['cyn'], hl=2, sh=2)
    moon = disc(11, 12, 5) & ~disc(13.5, 10.5, 4)
    c.fill(moon, 14)
    c.fill(rect(7, 19, 15, 19), 27)
    for x in (8, 11, 14):
        c.vline(x, 20, 22, 12)
    return c


@reg
def r_rabbit_foot():
    c = C()

    def body(u, v):
        w = 2.8 + (v + 8) * 0.2
        m = (np.abs(u) <= w) & (v >= -7) & (v <= 6)
        for tu, tv in ((-3.6, 8.2), (0, 9.2), (3.6, 8.2)):
            m |= ((u - tu) ** 2 + (v - tv) ** 2) <= 2.5 ** 2
        return m
    foot = rmask(body, 11.5, 12.5, 10)
    c.shade(foot, [30, 31, 31, 31], hl=2, sh=2)
    for tu in (-1.9, 1.9):
        c.fill(rmask(lambda u, v, tu=tu: (np.abs(u - tu) < 0.5) & (v >= 6.5) & (v <= 9.5), 11.5, 12.5, 10) & foot, 29)
    for tu, tv in ((-3.6, 10.2), (0, 11.2), (3.6, 10.2)):
        c.fill(rmask(lambda u, v, tu=tu, tv=tv: ((u - tu) ** 2 + (v - tv) ** 2) <= 0.6, 11.5, 12.5, 10) & foot, 8)
    cap = rmask(lambda u, v: (np.abs(u) <= 3.4) & (v >= -9.5) & (v <= -6), 11.5, 12.5, 10)
    c.shade(cap, RAMP['yel'], hl=1, sh=1)
    c.fill(ring(8.5, 2.5, 2.6, 1.2), 27)
    c.dots([(11, 12, 29), (13, 14, 29), (9, 10, 29), (12, 9, 30)])
    return c


@reg
def r_crystal_ball():
    c = C()
    base = poly([(5, 22), (7, 18), (16, 18), (18, 22)])
    c.shade(base, RAMP['yel'], hl=1, sh=1)
    ball = disc(11.5, 10.5, 9)
    c.shade(ball, RAMP['vio'], hl=3, sh=3)
    c.fill(star(11.5, 11, 4.5, 1.6, 4), 27)
    c.fill(star(11.5, 11, 2, 0.9, 4), 28)
    c.dot(6, 6, 21); c.dot(7, 5, 21); c.dot(6, 7, 21); c.dot(8, 4, 21)
    return c


@reg
def r_callers_ring():
    c = C()
    band = ring(11.5, 14.5, 8.5, 5.5)
    c.shade(band, RAMP['yel'], hl=1, sh=1)
    gem = poly([(11.5, 1), (16, 4.5), (11.5, 8), (7, 4.5)])
    c.shade(gem, RAMP['cyn'], hl=1, sh=1)
    c.fill(rect(9, 3, 10, 4), 14)
    c.fill(pts((11, 2), (12, 2)), 14)
    c.fill(poly([(9, 8), (14, 8), (13, 10), (10, 10)]), 26)
    return c


@reg
def r_double_or_nothing():
    c = C()
    coin = disc(11.5, 11.5, 10)
    c.shade(coin, RAMP['yel'], hl=2, sh=2)
    c.fill(ring(11.5, 11.5, 8.2, 7.4), 22)
    two = ["#####", "....#", "#####", "#....", "#####"]
    two = ["####.", "...##", "..##.", ".##..", "#####"]
    big = glyph([".###.", "#...#", "....#", "...#.", "..#..", ".#...", "#####"], 13, 8)
    cross = glyph(["#.#", ".#.", "#.#"], 7, 10)
    c.fill(big | cross, 22)
    return c


@reg
def r_edge_grinder():
    c = C()
    wheel = disc(9.5, 12, 8.5)
    c.shade(wheel, RAMP['mau'], hl=2, sh=2)
    for a in range(0, 360, 45):
        x1 = 9.5 + 7 * math.cos(math.radians(a)); y1 = 12 + 7 * math.sin(math.radians(a))
        x2 = 9.5 + 3.5 * math.cos(math.radians(a)); y2 = 12 + 3.5 * math.sin(math.radians(a))
        c.fill(line((round(x1), round(y1)), (round(x2), round(y2))) & wheel, 29)
    c.fill(disc(9.5, 12, 2.5), 3)
    c.fill(disc(9.5, 12, 1), 30)
    coin = rrect(17, 8, 19, 16, 1)
    c.shade(coin, RAMP['yel'], hl=1, sh=1)
    c.dots([(21, 8, 27), (22, 9, 28), (20, 6, 28), (22, 15, 27), (21, 17, 28), (21, 11, 31), (20, 12, 28), (22, 12, 27), (21, 13, 28)])
    return c


@reg
def r_fat_wallet():
    c = C()
    body = rrect(2, 6, 21, 20, 2)
    c.shade(body, RAMP['org'], hl=2, sh=2)
    c.fill(rect(3, 6, 20, 8), 24)
    c.fill(rect(3, 9, 20, 9), 22)
    c.fill(disc(11.5, 5, 3.5) & rect(0, 0, 23, 6), 27)
    c.fill(rect(10, 2, 12, 3), 28)
    flap = rrect(14, 11, 22, 17, 1)
    c.shade(flap, RAMP['yel'], hl=1, sh=1)
    c.fill(disc(17, 14, 1), 22)
    return c


@reg
def r_discount_card():
    c = C()
    card = rrect(1, 5, 22, 19, 2)
    c.shade(card, RAMP['vio'], hl=2, sh=1)
    c.fill(rect(2, 8, 21, 10), 2)
    c.fill(rect(3, 13, 9, 13), 21); c.fill(rect(3, 16, 7, 16), 21)
    c.fill(star(16.5, 15.5, 3.5, 1.6, 4), 27)
    c.fill(star(16.5, 15.5, 1.5, 0.7, 4), 28)
    return c


@reg
def r_extra_pocket():
    c = C()
    bag = ell(11.5, 14, 8.5, 8) | rect(8, 2, 15, 8)
    bag = bag & rect(0, 2, 23, 22)
    c.shade(bag, RAMP['lim'], hl=2, sh=2)
    c.fill(rect(6, 6, 17, 7), 15)
    c.fill(rect(7, 2, 8, 6), 22); c.fill(rect(15, 2, 16, 6), 22)
    pocket = rrect(8, 12, 15, 19, 1)
    c.shade(pocket, RAMP['yel'], hl=1, sh=1)
    c.fill(rect(10, 15, 13, 16), 22); c.fill(rect(11, 14, 12, 17), 22)
    return c


@reg
def r_big_hand():
    c = C()
    palm = rrect(5, 11, 17, 21, 2)
    c.shade(palm, RAMP['lim'], hl=2, sh=2)
    for i, (x, top) in enumerate(((5, 4), (8, 1), (11, 1), (14, 3))):
        f = rrect(x, top, x + 2, 12, 1)
        c.shade(f, RAMP['lim'], hl=1, sh=1)
    thumb = poly([(17, 15), (21, 11), (22, 13), (18, 18)])
    c.shade(thumb, RAMP['lim'], hl=1, sh=1)
    c.fill(rect(6, 12, 16, 12), 16)
    for x in (8, 11, 14):
        c.vline(x, 11, 12, 15)
    return c


@reg
def r_mojo_jar():
    c = C()
    jar = rrect(4, 7, 19, 21, 3)
    c.shade(jar, RAMP['cyn'], hl=1, sh=1)
    c.fill(rrect(5, 12, 18, 20, 2), 8)
    c.fill(rect(5, 12, 18, 12), 9)
    c.fill(rect(6, 13, 7, 18), 10)
    c.fill(pts((10, 15), (14, 17), (12, 14)), 10)
    c.shade(rect(5, 3, 18, 6), RAMP['yel'], hl=1, sh=1)
    c.fill(rect(7, 7, 16, 7), 14)
    return c


@reg
def r_first_sip():
    c = C()
    cup = poly([(4, 8), (17, 8), (15, 21), (6, 21)])
    c.shade(cup, RAMP['cyn'], hl=1, sh=1)
    c.fill(rect(4, 6, 17, 8), 31)
    c.fill(rect(5, 5, 16, 5), 31)
    c.fill(poly([(7, 13), (14, 13), (13, 19), (8, 19)]), 9)
    c.fill(rect(13, 1, 14, 9), 27) ; c.fill(rect(10, 1, 13, 1), 27)
    c.fill(rect(10, 1, 10, 2), 22)
    handle = ring(18.5, 13.5, 4, 2) & rect(17, 0, 23, 23)
    c.fill(handle, 14)
    c.dot(20, 5, 14); c.dot(20, 4, 14)
    return c


@reg
def r_neon_heart():
    c = C()
    h = heart(11.5, 9, 7.5)
    c.shade(h, RAMP['mag'], hl=2, sh=2)
    c.fill(rect(5, 4, 6, 5), 10); c.dot(4, 6, 10); c.dot(7, 3, 10)
    # 네온 불빛 점
    c.dots([(20, 3, 27), (21, 4, 27), (20, 5, 27), (19, 4, 27)])
    return c


@reg
def r_snack_bag():
    c = C()
    bag = poly([(5, 4), (18, 4), (19, 21), (4, 21)])
    c.shade(bag, RAMP['org'], hl=1, sh=1)
    for x in range(5, 19, 2):
        c.fill(rect(x, 1, x, 4), 25)
        c.fill(rect(x, 2, x, 3), 24)
    c.fill(rect(5, 1, 18, 1), 25)
    c.fill(poly([(5, 4), (18, 4), (18, 5), (5, 5)]), 22)
    c.fill(star(11.5, 13, 4.5, 2, 5), 27)
    c.fill(star(11.5, 13, 2, 1, 5), 28)
    c.fill(rect(10, 1, 13, 1), 31)
    return c


@reg
def r_lucky_cat():
    c = C()
    body = rrect(5, 11, 18, 21, 2)
    c.shade(body, RAMP['mau'], hl=2, sh=2)
    head = rrect(4, 4, 19, 13, 2)
    c.shade(head, RAMP['mau'], hl=1, sh=1)
    c.fill(poly([(4, 4), (4, 0), (8, 4)]), 31); c.fill(poly([(19, 4), (19, 0), (15, 4)]), 31)
    c.fill(rect(7, 8, 8, 9), 6); c.fill(rect(15, 8, 16, 9), 6)
    c.fill(pts((11, 10), (12, 10)), 9)
    c.fill(rect(9, 11, 14, 11), 27); c.fill(disc(11.5, 14, 1.5), 27)
    paw = rrect(17, 7, 21, 14, 1)
    c.shade(paw, RAMP['mau'], hl=1, sh=1)
    c.fill(disc(11.5, 17, 2.5), 27)
    c.fill(rect(11, 16, 12, 18), 22)
    return c


@reg
def r_pair_pin():
    c = C()
    back = rrect(2, 3, 14, 19, 1)
    c.shade(back, RAMP['mau'], hl=1, sh=1)
    c.fill(rect(2, 3, 14, 3), 31)
    c.fill(poly([(8, 8), (11, 11), (8, 14), (5, 11)]), 8)
    front = rrect(9, 6, 21, 22, 1)
    c.fill(rrect(8, 5, 21, 21, 1), 6)
    c.shade(rrect(9, 6, 20, 20, 1), [30, 31, 31, 31], hl=1, sh=1)
    c.fill(poly([(14.5, 10), (17.5, 13), (14.5, 16), (11.5, 13)]), 9)
    c.fill(poly([(14.5, 11), (16, 13), (14.5, 15), (13, 13)]), 10)
    c.fill(rect(10, 7, 11, 8), 8)
    return c


@reg
def r_triple_crown():
    c = C()
    crown = poly([(2, 19), (2, 7), (7, 12), (11.5, 3), (16, 12), (21, 7), (21, 19)])
    c.shade(crown, RAMP['yel'], hl=2, sh=2)
    c.fill(rect(2, 16, 21, 19), 26)
    c.fill(rect(2, 16, 21, 16), 22)
    c.fill(disc(11.5, 6, 1.2), 9)
    c.fill(disc(4, 9, 1), 13); c.fill(disc(19, 9, 1), 13)
    c.fill(rect(5, 17, 6, 18), 9); c.fill(rect(11, 17, 12, 18), 13); c.fill(rect(17, 17, 18, 18), 17)
    return c


@reg
def r_pattern_book():
    c = C()
    book = rrect(3, 1, 20, 22, 1)
    c.shade(book, RAMP['vio'], hl=1, sh=1)
    c.fill(rect(3, 1, 5, 22), 4)
    for y in (4, 9, 14, 19):
        c.fill(rect(1, y, 5, y + 1), 29)
    c.fill(rect(7, 4, 18, 8), 28)
    c.fill(rect(7, 4, 18, 4), 25)
    c.fill(glyph(["#.#", "###", "#.#"], 9, 5, '#'), 23)
    c.fill(glyph(["###", ".#.", ".#."], 13, 5), 12)
    # 패턴 줄: H T H
    row = glyph(["#.#", "###", "#.#"], 8, 11) | glyph(["#.#", "###", "#.#"], 16, 11)
    c.fill(row, 23)
    c.fill(glyph(["###", ".#.", ".#."], 12, 11), 12)
    return c


@reg
def r_spike_bracelet():
    c = C()
    band = ring(11.5, 12.5, 7.5, 4.5)
    c.shade(band, RAMP['mau'], hl=1, sh=1)
    cones = [
        ((11.5, 5), (10, 3), (13, 3), (11.5, 0)),
        ((11.5, 20), (10, 21), (13, 21), (11.5, 23)),
        ((4, 12.5), (3, 11), (3, 14), (0, 12.5)),
        ((19, 12.5), (20, 11), (20, 14), (23, 12.5)),
        ((6, 7), (5, 6), (7, 5), (2.5, 2.5)),
        ((17, 7), (16, 5), (18, 6), (20.5, 2.5)),
        ((6, 18), (5, 19), (7, 20), (2.5, 22.5)),
        ((17, 18), (16, 20), (18, 19), (20.5, 22.5)),
    ]
    for base, a, b, tip in cones:
        c.fill(poly([a, b, tip]), 30)
    c.dot(11, 3, 31); c.dot(4, 3, 31)
    return c


@reg
def r_slime_armor():
    c = C()
    body = poly([(3, 4), (8, 2), (15, 2), (20, 4), (22, 10), (18, 12), (17, 20), (6, 20), (5, 12), (1, 10)])
    c.shade(body, RAMP['lim'], hl=2, sh=2)
    c.fill(rect(9, 2, 14, 4), 15)
    c.fill(poly([(9, 2), (14, 2), (11.5, 5)]), 6)
    for x, ln in ((7, 3), (11, 1), (15, 4)):
        c.fill(rect(x, 20, x + 1, 20 + ln), 16)
        c.fill(rect(x, 20 + ln, x + 1, 20 + ln), 17)
    c.fill(disc(8, 8, 1), 18); c.dot(7, 7, 18)
    c.fill(rect(11, 8, 12, 15), 15)
    return c


@reg
def r_moon_dust():
    c = C()
    moon = disc(10, 10, 9) & ~disc(14.5, 7.5, 7.5)
    c.shade(moon, RAMP['yel'], hl=2, sh=2)
    c.fill(moon & disc(7, 12, 1), 22)
    for x, y, col in ((15, 14, 28), (18, 17, 27), (13, 19, 28), (20, 12, 27), (17, 21, 26), (21, 20, 28), (15, 17, 27)):
        c.dot(x, y, col)
    c.fill(sparkle(18, 6, 2), 28)
    return c


@reg
def r_laser_pointer():
    c = C()
    pen = poly([(2, 18), (4, 20), (15, 9), (13, 7)])
    c.shade(pen, RAMP['mau'], hl=1, sh=1)
    c.fill(line((13, 7), (15, 9), 3), 24)
    c.fill(disc(3.5, 19, 1.6), 9)
    c.fill(line((15, 9), (20, 4), 1), 23)
    c.fill(disc(21, 3, 1.8), 24)
    c.fill(sparkle(21, 3, 2), 27)
    c.dot(21, 3, 31)
    return c


@reg
def r_tail_lamp():
    c = C()
    c.fill(ring(11.5, 4, 3, 1.5) & rect(0, 0, 23, 4), 30)
    top = rrect(6, 4, 17, 6, 1)
    c.shade(top, RAMP['mau'], hl=1, sh=1)
    body = rrect(5, 6, 18, 19, 2)
    c.shade(body, RAMP['cyn'], hl=2, sh=2)
    c.fill(ell(11.5, 13, 3, 4), 14)
    c.fill(ell(11.5, 13, 2, 3), 31)
    c.fill(rect(6, 19, 17, 21), 29)
    c.fill(rect(7, 19, 16, 19), 30)
    return c


@reg
def r_flip_glove():
    c = C()
    cuff = rrect(5, 17, 17, 22, 1)
    c.shade(cuff, RAMP['mau'], hl=1, sh=1)
    c.fill(rect(5, 19, 17, 19), 29)
    palm = rrect(3, 7, 18, 18, 2)
    for x in (3, 7, 11, 15):
        palm |= rrect(x, 2, x + 3, 9, 1)
    thumb = poly([(17, 11), (22, 9), (23, 13), (18, 16)])
    c.shade(palm, RAMP['mag'], hl=2, sh=2)
    c.shade(thumb, RAMP['mag'], hl=1, sh=1)
    for x in (6, 10, 14):
        c.vline(x, 2, 8, 7)
    c.fill(arc(10.5, 13, 3.6, 2, 200, 340), 13)
    c.fill(arc(10.5, 13, 3.6, 2, 20, 160), 13)
    c.fill(arrow_head(10.5, 13, 2.8, 340, w=2.0, ln=2.5), 14)
    c.fill(arrow_head(10.5, 13, 2.8, 160, w=2.0, ln=2.5), 14)
    return c


@reg
def r_retoss_token():
    c = C()
    tok = disc(11.5, 11.5, 10)
    c.shade(tok, RAMP['vio'], hl=2, sh=2)
    c.fill(arc(11.5, 11.5, 6.4, 4.6, 190, 330), 31)
    c.fill(arc(11.5, 11.5, 6.4, 4.6, 10, 150), 31)
    c.fill(arrow_head(11.5, 11.5, 5.5, 330, w=2.6, ln=3.6), 28)
    c.fill(arrow_head(11.5, 11.5, 5.5, 150, w=2.6, ln=3.6), 28)
    return c


@reg
def r_spare_change():
    c = C()
    for cx, cy, r in ((8, 15, 6), (16, 17, 5), (13, 8, 6)):
        c.shade(disc(cx, cy, r), RAMP['yel'], hl=1, sh=1)
        c.fill(ring(cx, cy, r - 2, r - 3), 22) if r > 5 else None
    c.fill(disc(13, 8, 2), 26) ; c.fill(disc(13, 8, 1), 28)
    c.fill(rect(7, 14, 9, 16), 22)
    return c


@reg
def r_gilded_frame():
    c = C()
    f = rect(1, 2, 22, 21)
    c.shade(f, RAMP['yel'], hl=1, sh=1)
    c.fill(rect(4, 5, 19, 18), 22)
    c.fill(rect(5, 6, 18, 17), 4)
    c.fill(rect(5, 6, 18, 11), 19)
    c.fill(poly([(5, 17), (10, 11), (14, 15), (16, 13), (18, 17)]), 3)
    c.fill(disc(14.5, 9, 2), 28)
    c.fill(rect(1, 2, 3, 4), 28); c.fill(rect(20, 2, 22, 4), 28); c.fill(rect(1, 19, 3, 21), 22); c.fill(rect(20, 19, 22, 21), 22)
    return c


@reg
def r_fourth_choice():
    c = C()
    c.fill(rect(11, 2, 12, 22), 30)
    c.fill(rect(11, 2, 11, 22), 31)
    boards = [((12, 2, 21, 5), 'r', 'org'), ((2, 7, 11, 10), 'l', 'cyn'), ((12, 12, 21, 15), 'r', 'org'), ((2, 17, 11, 20), 'l', 'cyn')]
    for (x0, y0, x1, y1), d, rp in boards:
        if d == 'r':
            m = rect(x0, y0, x1 - 2, y1) | poly([(x1 - 2, y0), (x1 + 1, (y0 + y1) / 2), (x1 - 2, y1)])
        else:
            m = rect(x0 + 2, y0, x1, y1) | poly([(x0 + 2, y0), (x0 - 1, (y0 + y1) / 2), (x0 + 2, y1)])
        c.shade(m, RAMP[rp], hl=0, sh=1)
    return c


@reg
def r_hex_breaker():
    c = C()
    hexa = poly([(11.5, 1), (20, 6), (20, 17), (11.5, 22), (3, 17), (3, 6)])
    c.shade(hexa, RAMP['vio'], hl=2, sh=2)
    c.fill(ring(11.5, 11.5, 5, 3.5), 21)
    crack = line((13, 1), (10, 7), 1) | line((10, 7), (14, 12), 1) | line((14, 12), (10, 17), 1) | line((10, 17), (12, 22), 1)
    c.fill(crack, 0)
    c.fill(shift(crack, 1, 0) & hexa & ~crack, 3)
    # 오른쪽 조각을 살짝 밀기
    return c


@reg
def r_tilt_guard():
    c = C()
    rim = disc(11.5, 11.5, 10)
    c.shade(rim, RAMP['mau'], hl=2, sh=2)
    c.fill(disc(11.5, 11.5, 7.5), 11)
    c.fill(disc(11.5, 11.5, 7), 12)
    c.fill(rect(11, 5, 12, 18), 11)
    c.fill(rect(5, 11, 18, 12), 11)
    c.fill(ring(11.5, 11.5, 3.5, 2), 14)
    c.fill(disc(11.5, 11.5, 1.5), 31)
    return c


@reg
def r_bust_battery():
    c = C()
    body = rrect(5, 4, 18, 22, 1)
    c.shade(body, RAMP['lim'], hl=1, sh=1)
    c.shade(rect(9, 1, 14, 3), RAMP['mau'], hl=1, sh=0)
    c.fill(rect(7, 6, 16, 8), 6)
    bolt = poly([(13, 8), (8, 15), (11, 15), (10, 21), (16, 12), (12, 12)])
    c.fill(bolt, 27)
    c.fill(poly([(12, 9), (9, 14), (11, 14)]), 28)
    return c


@reg
def r_shadow_dice():
    c = C()
    d4 = poly([(11.5, 1), (22, 20), (1, 20)])
    c.shade(d4, [2, 3, 4, 19], hl=2, sh=2)
    c.fill(poly([(11.5, 1), (11.5, 20), (22, 20)]), 3)
    c.fill(poly([(11.5, 1), (11.5, 20), (1, 20)]), 4)
    c.fill(ring(11, 13, 3.5, 2) & ~disc(13, 12, 3), 21)
    c.fill(disc(11, 13, 3) & ~disc(13, 12, 3), 21)
    return c


@reg
def r_sun_dice():
    c = C()
    top = poly([(11.5, 3), (21, 8), (11.5, 13), (2, 8)])
    left = poly([(2, 8), (11.5, 13), (11.5, 22), (2, 17)])
    right = poly([(21, 8), (11.5, 13), (11.5, 22), (21, 17)])
    c.fill(top, 28); c.fill(left, 27); c.fill(right, 26)
    c.fill(disc(11.5, 8, 2), 24); c.fill(disc(11.5, 8, 1), 23)
    c.fill(rect(5, 13, 6, 14), 22); c.fill(rect(8, 17, 9, 18), 22)
    c.fill(rect(14, 16, 15, 17), 22); c.fill(rect(17, 13, 18, 14), 22)
    c.dot(11, 8, 23)
    c.fill(rect(11, 13, 11, 21), 22)
    return c


@reg
def r_merge_glue():
    c = C()
    nozzle = poly([(9, 1), (14, 1), (13, 7), (10, 7)])
    c.shade(nozzle, RAMP['org'], hl=1, sh=1)
    body = rrect(5, 7, 18, 19, 2)
    c.shade(body, [29, 31, 31, 31], hl=1, sh=1)
    c.fill(rect(6, 10, 17, 15), 12)
    c.fill(rect(6, 10, 17, 10), 14)
    c.fill(rect(11, 20, 12, 21), 31)
    c.fill(disc(11.5, 21, 1), 31)
    return c


ORDER = ['lucky_antenna', 'spore_cap', 'chitin_plate', 'eel_coil', 'void_pupil', 'twin_bell',
         'insurance', 'chill_stone', 'hot_sauce', 'weighted_coin', 'tails_charm', 'rabbit_foot', 'crystal_ball',
         'callers_ring', 'double_or_nothing', 'edge_grinder', 'fat_wallet', 'discount_card', 'extra_pocket',
         'big_hand', 'mojo_jar', 'first_sip', 'neon_heart', 'snack_bag', 'lucky_cat', 'pair_pin', 'triple_crown',
         'pattern_book', 'spike_bracelet', 'slime_armor', 'moon_dust', 'laser_pointer', 'tail_lamp', 'flip_glove',
         'retoss_token', 'spare_change', 'gilded_frame', 'fourth_choice', 'hex_breaker', 'tilt_guard',
         'bust_battery', 'shadow_dice', 'sun_dice', 'merge_glue']

if __name__ == '__main__':
    out = []
    for k in ORDER:
        out.append((k, R[k]().finish()))
    sh = contact_items = None
    from PIL import Image
    ims = [i for _, i in out]
    pxlib.contact_sheet(ims, [k for k, _ in out], scale=6, cols=8).save('/tmp/relics_a.png')
    print(len(out))
