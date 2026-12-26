"""유물 아이콘 24×24 — 보스 12 + 이벤트 4, 소모품 15 (GDD §7.6·§7.7)."""
import os, sys, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from draw import *  # noqa

R = {}
S = {}


def reg(f):
    R[f.__name__[2:]] = f
    return f


def sreg(f):
    S[f.__name__[2:]] = f
    return f


def C():
    return Canvas(24)


def ring_edge(m):
    pad = np.pad(m, 1)
    nb = pad[:-2, 1:-1] | pad[2:, 1:-1] | pad[1:-1, :-2] | pad[1:-1, 2:]
    return nb & ~m


def polar(cx, cy, r, deg):
    return cx + r * math.cos(math.radians(deg)), cy + r * math.sin(math.radians(deg))


# ---------------------------------------------------------------- 보스 12
@reg
def r_house_chip():
    c = C()
    c.shade(disc(11.5, 11.5, 10.5), RAMP['mag'], hl=2, sh=2)
    for a in range(0, 360, 45):
        x, y = polar(11.5, 11.5, 8.6, a)
        c.fill(disc(round(x), round(y), 1.4), 31)
    c.fill(disc(11.5, 11.5, 6), 7)
    c.fill(disc(11.5, 11.5, 5), 8)
    c.fill(star(11.5, 11.5, 4, 1.7, 4), 27)
    return c


@reg
def r_loaded_pouch():
    c = C()
    body = ell(11.5, 15.5, 9, 6.5) | poly([(8, 8), (15, 8), (18, 13), (5, 13)])
    c.shade(body, [6, 29, 30, 31], hl=2, sh=2)
    flare = poly([(6, 2), (17, 2), (15, 7), (8, 7)])
    c.shade(flare, [6, 29, 30, 31], hl=1, sh=1)
    c.fill(rect(8, 3, 9, 6), 6)
    c.fill(rect(14, 3, 14, 6), 6)
    c.fill(rect(7, 8, 16, 9), 27)
    c.fill(rect(7, 9, 16, 9), 22)
    c.fill(poly([(7, 9), (3, 11), (4, 14)]), 27)
    c.fill(poly([(16, 9), (20, 11), (18, 14)]), 27)
    c.fill(rect(10, 12, 13, 15), 31)
    c.fill(poly([(8, 15), (15, 15), (11.5, 20)]), 31)
    return c


@reg
def r_void_dial():
    c = C()
    c.shade(disc(11.5, 11.5, 10.5), RAMP['mau'], hl=2, sh=2)
    c.fill(disc(11.5, 11.5, 7.5), 0)
    c.fill(ring(11.5, 11.5, 7.5, 6.5), 3)
    for a in range(-225, 46, 45):
        x, y = polar(11.5, 11.5, 9, a)
        c.dot(round(x), round(y), 29)
    c.fill(ring(11.5, 11.5, 4.5, 3), 20)
    c.fill(disc(11.5, 11.5, 1.6), 0)
    c.fill(poly([(11.5, 3), (13.5, 8), (9.5, 8)]), 24)
    c.fill(rect(11, 8, 12, 9), 24)
    c.dots([(9, 12, 21), (14, 10, 21)])
    return c


@reg
def r_greed_engine():
    c = C()
    gear = disc(11.5, 13, 7.5)
    for a in range(0, 360, 45):
        x, y = polar(11.5, 13, 8.7, a)
        gear |= disc(round(x), round(y), 1.8)
    gear = gear & rect(0, 3, 23, 23)
    c.shade(gear, RAMP['mau'], hl=2, sh=2)
    c.fill(disc(11.5, 13, 5), 29)
    c.shade(disc(11.5, 13, 4), RAMP['yel'], hl=1, sh=1)
    c.fill(rect(10, 12, 13, 13), 22)
    # 증기
    c.fill(disc(7, 1.5, 1.4) & rect(0, 0, 23, 23), 31)
    c.fill(disc(12.5, 1.5, 1.4), 30)
    c.fill(disc(17, 1.5, 1.4), 31)
    return c


@reg
def r_monks_calm():
    c = C()
    water = rect(2, 19, 21, 19) | rect(5, 21, 18, 21)
    c.fill(water, 12)
    c.fill(rect(7, 20, 16, 20), 14)
    mid = poly([(11.5, 2), (15, 8), (14, 15), (11.5, 18), (9, 15), (8, 8)])
    left = poly([(2, 7), (7, 9), (11, 18), (6, 17), (2, 12)])
    right = poly([(21, 7), (16, 9), (12, 18), (17, 17), (21, 12)])
    c.shade(left, RAMP['mag'], hl=1, sh=1)
    c.shade(right, RAMP['mag'], hl=1, sh=1)
    c.shade(mid, RAMP['mag'], hl=1, sh=1)
    c.fill(rect(11, 5, 12, 12), 10)
    c.fill(disc(11.5, 17, 1.2), 27)
    return c


@reg
def r_edge_lord():
    c = C()
    crown = poly([(6, 7), (6, 1), (9, 4), (11.5, 1), (14, 4), (17, 1), (17, 7)])
    c.shade(crown, RAMP['yel'], hl=1, sh=1)
    c.fill(rect(6, 5, 17, 7), 26)
    c.fill(rect(8, 5, 8, 6), 9); c.fill(rect(15, 5, 15, 6), 13)
    coin = rrect(6, 8, 17, 22, 2)
    c.fill(coin, 31)
    cols = [9, 24, 27, 17, 13, 20]
    for i, y in enumerate(range(8, 23)):
        c.hline(6, 17, y, cols[(y // 2) % 6])
    c.fill(shift(coin, 0, 0) & rect(16, 8, 17, 22), 29)
    c.fill(rect(7, 9, 7, 20), 31)
    return c


@reg
def r_prophets_tongue():
    c = C()
    lips = ell(11.5, 7, 10, 5)
    c.shade(lips, RAMP['mag'], hl=1, sh=1)
    c.fill(ell(11.5, 7, 8, 2.5), 6)
    tongue = rrect(7, 7, 16, 19, 3) | ell(11.5, 17, 4.5, 4.5)
    tongue = tongue & rect(0, 8, 23, 22)
    c.shade(tongue, [8, 9, 10, 10], hl=2, sh=2)
    c.vline(11, 10, 17, 8)
    c.vline(12, 10, 16, 8)
    c.dots([(9, 11, 10), (9, 12, 10)])
    c.fill(star(20, 3.5, 2.6, 0.9, 4), 27)
    return c


@reg
def r_echo_chamber():
    c = C()
    horn = poly([(2, 9), (8, 9), (15, 3), (15, 20), (8, 14), (2, 14)])
    c.shade(horn, RAMP['org'], hl=1, sh=1)
    c.fill(rect(2, 9, 2, 14), 22)
    c.shade(rect(4, 15, 7, 21), RAMP['mau'], hl=1, sh=1)
    c.fill(poly([(15, 3), (15, 20), (17, 21), (17, 2)]), 25)
    for r in (4, 7, 10):
        arc = ring(15, 11.5, r + 1, r) & rect(18, 0, 23, 23)
        c.fill(arc, 13 if r < 10 else 12)
    return c


@reg
def r_infinite_bag():
    c = C()
    handle = ring(11.5, 6, 5, 3.5) & rect(0, 0, 23, 6)
    c.fill(handle, 22)
    body = rrect(2, 7, 21, 22, 3)
    c.shade(body, RAMP['vio'], hl=2, sh=2)
    c.fill(rect(2, 7, 21, 8), 19)
    c.fill(ring(7.5, 15, 3.6, 1.6), 27)
    c.fill(ring(15.5, 15, 3.6, 1.6), 27)
    c.fill(line((9, 13), (14, 17), 2), 27)
    c.fill(line((14, 13), (9, 17), 2), 27)
    c.fill(rect(11, 15, 12, 15), 28)
    return c


@reg
def r_blood_chips():
    c = C()
    for y in (16, 11, 6):
        ch = rrect(3, y, 20, y + 4, 2)
        c.shade(ch, RAMP['org'], hl=1, sh=1)
        for x in (5, 17):
            c.fill(rect(x, y + 1, x + 1, y + 3), 31)
        c.fill(rect(10, y + 1, 13, y + 3), 25)
    for x, ln in ((6, 2), (12, 1), (17, 3)):
        c.fill(rect(x, 21, x + 1, 21 + ln), 22)
    return c


@reg
def r_time_loop():
    c = C()
    arc = ring(11.5, 11.5, 10.5, 8.5) & ~(rect(0, 0, 11, 6) & rect(0, 0, 11, 6))
    arc = ring(11.5, 11.5, 10.5, 8.5) & ~rect(0, 0, 11, 5)
    c.fill(arc, 13)
    c.fill(poly([(12, 0), (12, 8), (6, 4)]), 14)
    c.shade(disc(11.5, 11.5, 7), [29, 31, 31, 31], hl=1, sh=1)
    c.fill(rect(11, 6, 12, 12), 6)
    c.fill(rect(12, 12, 16, 13), 6)
    c.dot(11, 12, 6); c.dot(12, 12, 6)
    return c


@reg
def r_croupier_badge():
    c = C()
    c.fill(poly([(6, 15), (11, 15), (8, 22), (5, 20)]), 8)
    c.fill(poly([(12, 15), (17, 15), (18, 20), (15, 22)]), 7)
    c.shade(disc(11.5, 9.5, 8.5), RAMP['yel'], hl=2, sh=2)
    c.fill(ring(11.5, 9.5, 6, 5), 22)
    c.fill(disc(11.5, 9.5, 5), 26)
    c.fill(star(11.5, 9.5, 4.2, 1.8, 5), 28)
    c.fill(rect(11, 8, 12, 9), 27)
    return c


# ---------------------------------------------------------------- 이벤트 4
@reg
def r_cracked_mirror():
    c = C()
    handle = poly([(10, 15), (13, 15), (14, 22), (9, 22)])
    c.shade(handle, RAMP['yel'], hl=1, sh=1)
    frame = ell(11.5, 8.5, 9, 7.5)
    c.shade(frame, RAMP['yel'], hl=1, sh=1)
    glass = ell(11.5, 8.5, 7, 5.5)
    c.fill(glass, 14)
    c.fill(poly([(5, 8), (9, 4), (12, 4), (7, 10)]) & glass, 31)
    crack = line((12, 3), (11, 7), 1) | line((11, 7), (15, 9), 1) | line((11, 7), (9, 12), 1) | line((15, 9), (18, 8), 1)
    c.fill(crack & glass, 11)
    return c


@reg
def r_moth_wings():
    c = C()
    up_l = poly([(11, 11), (3, 2), (1, 9), (6, 14)])
    up_r = poly([(12, 11), (20, 2), (22, 9), (17, 14)])
    lo_l = poly([(11, 12), (5, 14), (4, 21), (11, 19)])
    lo_r = poly([(12, 12), (18, 14), (19, 21), (12, 19)])
    for m in (up_l, up_r):
        c.shade(m, RAMP['vio'], hl=1, sh=1)
    for m in (lo_l, lo_r):
        c.shade(m, RAMP['mag'], hl=1, sh=1)
    for x, y in ((6, 8), (17, 8)):
        c.fill(disc(x, y, 2.4), 27)
        c.fill(disc(x, y, 1.2), 6)
    c.fill(rect(11, 7, 12, 19), 3)
    c.dots([(10, 5, 31), (13, 5, 31), (9, 4, 30), (14, 4, 30)])
    return c


@reg
def r_dealers_eye():
    c = C()
    chain = [(17, 17), (18, 19), (17, 21), (19, 22)]
    for p in chain:
        c.dot(p[0], p[1], 27)
    c.shade(disc(10.5, 10.5, 9.5), RAMP['yel'], hl=2, sh=2)
    c.fill(disc(10.5, 10.5, 7), 31)
    c.fill(disc(10.5, 10.5, 7) & ~shift(disc(10.5, 10.5, 7), 1, 1), 30)
    eye = poly([(5, 10.5), (10.5, 6), (16, 10.5), (10.5, 15)])
    c.fill(eye, 14)
    c.fill(disc(10.5, 10.5, 2.6), 12)
    c.fill(disc(10.5, 10.5, 1.3), 0)
    c.dot(9, 9, 31)
    return c


@reg
def r_lucky_sevens():
    c = C()
    bar = rect(3, 2, 19, 7)
    stem = poly([(19, 7), (13, 7), (7, 22), (13, 22)])
    seven = bar | stem
    c.shade(seven, RAMP['yel'], hl=2, sh=2)
    c.fill(rect(4, 3, 18, 3), 28)
    c.dots([(21, 4, 28), (20, 3, 27), (21, 2, 28), (22, 3, 27), (3, 20, 17), (2, 19, 17), (4, 19, 17), (3, 18, 17), (3, 21, 17)])
    return c


# ---------------------------------------------------------------- 소모품 15
@sreg
def s_trip_candy():
    c = C()
    wl = poly([(1, 5), (8, 10), (8, 14), (1, 19), (3, 12)])
    wr = poly([(22, 5), (15, 10), (15, 14), (22, 19), (20, 12)])
    c.shade(wl, RAMP['cyn'], hl=1, sh=1)
    c.shade(wr, RAMP['cyn'], hl=1, sh=1)
    body = ell(11.5, 12, 7.5, 6)
    c.shade(body, RAMP['mag'], hl=2, sh=2)
    for k in (-4, 0, 4):
        c.fill(line((8 + k, 17), (14 + k, 7), 2) & body, 20 if k else 19)
    c.fill(rect(7, 8, 8, 9), 10)
    return c


@sreg
def s_luck_drop():
    c = C()
    c.fill(rect(11, 15, 12, 22), 31)
    c.fill(rect(12, 15, 12, 22), 30)
    pop = disc(11.5, 9, 8)
    c.shade(pop, RAMP['yel'], hl=2, sh=2)
    c.fill(ring(11.5, 9, 5.2, 4), 24)
    c.fill(ring(11.5, 9, 2.6, 1.4), 24)
    c.fill(rect(7, 4, 8, 5), 28)
    return c


@sreg
def s_mirror_candy():
    c = C()
    d = poly([(11.5, 1), (21, 11.5), (11.5, 22), (2, 11.5)])
    c.shade(d, RAMP['cyn'], hl=0, sh=0)
    c.fill(d & rect(12, 0, 23, 23), 14)
    c.fill(d & rect(0, 0, 11, 11), 13)
    c.fill(d & rect(12, 12, 23, 23), 13)
    c.vline(11, 3, 20, 31)
    c.vline(12, 3, 20, 31)
    c.dots([(6, 10, 31), (7, 11, 31), (6, 12, 31), (17, 10, 12), (16, 11, 12), (17, 12, 12)])
    return c


@sreg
def s_retoss_jelly():
    c = C()
    jelly = rrect(2, 4, 21, 21, 4)
    c.shade(jelly, RAMP['org'], hl=2, sh=2)
    c.fill(arc(11.5, 12.5, 6.2, 4.2, 195, 340), 28)
    c.fill(arc(11.5, 12.5, 6.2, 4.2, 15, 160), 28)
    c.fill(arrow_head(11.5, 12.5, 5.2, 340, w=3.0, ln=3.8), 28)
    c.fill(arrow_head(11.5, 12.5, 5.2, 160, w=3.0, ln=3.8), 28)
    c.dots([(5, 6, 25), (6, 6, 25), (4, 7, 25)])
    return c


@sreg
def s_mojo_soda():
    c = C()
    can = rrect(5, 5, 18, 22, 2)
    c.shade(can, RAMP['vio'], hl=2, sh=2)
    c.shade(rect(6, 3, 17, 5), RAMP['mau'], hl=1, sh=1)
    bolt = poly([(13, 8), (8, 14), (11.5, 14), (10, 20), (16, 12), (12.5, 12)])
    c.fill(bolt, 27)
    c.fill(line((14, 3), (19, 0)), 27)
    return c


@sreg
def s_heal_jelly():
    c = C()
    plate = rrect(2, 20, 21, 22, 1)
    c.shade(plate, RAMP['mau'], hl=1, sh=0)
    mold = poly([(5, 8), (18, 8), (21, 20), (2, 20)]) | ell(11.5, 8, 6.5, 4)
    c.shade(mold, RAMP['lim'], hl=2, sh=2)
    c.fill(ell(11.5, 7, 4.5, 2), 18)
    c.fill(disc(11.5, 3.5, 2), 9)
    c.fill(rect(11, 1, 12, 2), 16)
    c.fill(rect(10, 12, 13, 18), 31)
    c.fill(rect(8, 14, 15, 16), 31)
    c.dots([(6, 11, 18), (6, 12, 18)])
    return c


@sreg
def s_bubble_wrap():
    c = C()
    sheet = rrect(1, 2, 22, 21, 2)
    c.shade(sheet, [12, 14, 14, 31], hl=1, sh=1)
    popped = {(1, 1), (2, 0)}
    for j in range(3):
        for i in range(3):
            cx, cy = 5 + i * 6.5, 6 + j * 6.5
            cx, cy = round(cx), round(cy)
            if (i, j) in popped:
                c.fill(disc(cx, cy, 2.2), 11)
                c.fill(disc(cx, cy, 1.2), 12)
            else:
                c.fill(disc(cx, cy, 2.8), 13)
                c.fill(rect(cx - 2, cy - 2, cx - 1, cy - 1), 31)
    return c


@sreg
def s_chill_mint():
    c = C()
    mint = disc(11.5, 11.5, 10.5) & ~disc(11.5, 11.5, 3.5)
    c.shade(mint, [14, 31, 31, 31], hl=2, sh=2)
    for a in (20, 140, 260):
        for r in range(4, 10):
            x, y = polar(11.5, 11.5, r, a)
            x2, y2 = polar(11.5, 11.5, r, a + 18)
            c.fill(line((round(x), round(y)), (round(x2), round(y2))) & mint, 12)
    c.fill(ring(11.5, 11.5, 4.6, 3.6) & mint, 14)
    return c


@sreg
def s_hype_pepper():
    c = C()
    n = 24
    chili = np.zeros((n, n), bool)
    for i in range(0, 41):
        t = i / 40.0
        x = (1 - t) ** 2 * 7 + 2 * t * (1 - t) * 5 + t * t * 20
        y = (1 - t) ** 2 * 8 + 2 * t * (1 - t) * 21 + t * t * 20
        r = 5.0 * (1 - t) + 0.8 * t
        chili |= disc(x, y, r)
    c.shade(chili, [22, 23, 24, 25], hl=2, sh=1)
    c.fill(poly([(2, 4), (9, 2), (11, 6), (5, 8)]), 16)
    c.fill(rect(7, 1, 8, 3), 15)
    c.fill(poly([(3, 4), (8, 3), (8, 4), (4, 5)]), 17)
    c.dots([(5, 11, 25), (5, 12, 25), (6, 14, 25)])
    return c


@sreg
def s_bless_incense():
    c = C()
    bowl = ell(11.5, 19, 9, 3.5) & rect(0, 17, 23, 22)
    c.shade(bowl, RAMP['yel'], hl=1, sh=1)
    c.fill(rect(5, 18, 18, 18), 28)
    for x0, x1 in ((7, 3), (11, 11), (15, 19)):
        c.fill(line((x0, 18), (x1, 9)), 25)
        c.dot(x1, 9, 24)
    sm = [(3, 7), (4, 6), (3, 5), (4, 4), (3, 3)]
    sm2 = [(11, 7), (12, 6), (11, 5), (12, 4), (11, 3), (12, 2)]
    sm3 = [(19, 7), (18, 6), (19, 5), (18, 4), (19, 3)]
    for p in sm + sm2 + sm3:
        c.dot(p[0], p[1], 21)
    for p in (sm2[0], sm2[2], sm2[4]):
        c.dot(p[0], p[1], 31)
    return c


@sreg
def s_clone_jelly():
    c = C()

    def blob(cx, cy, w, h, rp):
        b = ell(cx, cy, w, h) & rect(0, 0, 23, cy + 1)
        b |= rrect(round(cx - w), cy, round(cx + w), cy + h, 2)
        c.shade(b, RAMP[rp], hl=2, sh=2)
        return b
    back = blob(8, 9, 6, 5, 'cyn')
    c.fill(ring_edge(back), 6)
    front = blob(15, 13, 7, 6, 'cyn')
    c.fill(rect(10, 8, 11, 9), 31)
    c.dots([(13, 10, 31), (14, 10, 31), (18, 10, 31), (19, 10, 31)])
    c.dots([(13, 11, 6), (18, 11, 6)])
    c.fill(rect(15, 15, 16, 15), 7)
    c.dots([(11, 11, 14), (10, 12, 14)])
    return c


@sreg
def s_oracle_lens():
    c = C()
    c.fill(line((15, 16), (21, 22), 3), 22)
    c.shade(poly([(15, 15), (17, 13), (22, 18), (20, 20)]), RAMP['org'], hl=0, sh=1)
    rim = ring(9.5, 9.5, 8.5, 6)
    c.shade(rim, RAMP['yel'], hl=1, sh=1)
    c.fill(disc(9.5, 9.5, 6), 14)
    c.fill(star(9.5, 9.5, 4.2, 1.4, 4), 20)
    c.fill(star(9.5, 9.5, 2, 0.8, 4), 31)
    c.fill(rect(5, 5, 6, 5), 31)
    return c


@sreg
def s_antidote():
    c = C()
    flask = poly([(9, 3), (14, 3), (14, 9), (21, 21), (2, 21), (9, 9)])
    c.shade(flask, [14, 31, 31, 31], hl=1, sh=1)
    liquid = poly([(6, 15), (17, 15), (20, 20), (3, 20)])
    c.fill(liquid & flask, 17)
    c.fill(rect(4, 15, 19, 15) & flask, 18)
    c.fill(liquid & flask & rect(0, 18, 23, 23), 16)
    c.fill(rrect(8, 1, 15, 3, 1), 22)
    c.dots([(9, 17, 18), (13, 18, 18), (11, 12, 17), (12, 10, 17)])
    return c


@sreg
def s_firecracker():
    c = C()
    for x0, rp in ((3, 'org'), (12, 'mag')):
        t = rect(x0, 8, x0 + 7, 22)
        c.shade(t, RAMP[rp], hl=1, sh=1)
        c.fill(rect(x0, 11, x0 + 7, 12), 27)
        c.fill(rect(x0, 18, x0 + 7, 19), 27)
        c.fill(rect(x0 + 2, 6, x0 + 5, 7), 25)
    c.fill(rect(2, 14, 21, 15), 28)
    c.fill(rect(2, 15, 21, 15), 26)
    c.fill(line((6, 6), (7, 3)), 29)
    c.fill(line((15, 6), (14, 3)), 29)
    c.dots([(7, 2, 27), (6, 1, 28), (8, 1, 28), (14, 2, 27), (15, 1, 28), (13, 1, 28), (14, 0, 28)])
    return c


@sreg
def s_call_token():
    c = C()
    tk = rrect(1, 5, 22, 19, 2)
    tk = tk & ~disc(1, 12, 2.5) & ~disc(22, 12, 2.5)
    c.shade(tk, RAMP['vio'], hl=2, sh=2)
    for y in range(6, 19, 3):
        c.dot(11, y, 21)
    # 앞면 ☀ / 뒷면 ☾
    c.fill(disc(6.5, 12, 2.2), 27)
    for a in range(0, 360, 90):
        x, y = polar(6.5, 12, 4, a)
        c.dot(round(x), round(y), 27)
    c.fill(disc(17, 12, 3) & ~disc(18.6, 11, 2.6), 13)
    return c


ORDER_B = ['house_chip', 'loaded_pouch', 'void_dial', 'greed_engine', 'monks_calm', 'edge_lord', 'prophets_tongue',
           'echo_chamber', 'infinite_bag', 'blood_chips', 'time_loop', 'croupier_badge',
           'cracked_mirror', 'moth_wings', 'dealers_eye', 'lucky_sevens']
ORDER_S = ['trip_candy', 'luck_drop', 'mirror_candy', 'retoss_jelly', 'mojo_soda', 'heal_jelly', 'bubble_wrap',
           'chill_mint', 'hype_pepper', 'bless_incense', 'clone_jelly', 'oracle_lens', 'antidote', 'firecracker',
           'call_token']

if __name__ == '__main__':
    a = [(k, R[k]().finish()) for k in ORDER_B]
    b = [(k, S[k]().finish()) for k in ORDER_S]
    pxlib.contact_sheet([i for _, i in a], [k for k, _ in a], scale=6, cols=8).save('/tmp/relics_b.png')
    pxlib.contact_sheet([i for _, i in b], [k for k, _ in b], scale=6, cols=8).save('/tmp/consum.png')
    print(len(a), len(b))
