"""유물 아이콘 24×24 — 저주 계열 8 + 이벤트 저주 유물 9 (미작화 17종)."""
import os, sys, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from draw import *  # noqa

R = {}


def reg(f):
    R[f.__name__[2:]] = f
    return f


def C():
    return Canvas(24)


# ---------------------------------------------------------------- 저주 계열
@reg
def r_debt_octopus():
    c = C()
    # 촉수
    for x0, x1 in ((5, 4), (9, 8), (13, 14), (17, 19)):
        c.shade(poly([(x0 - 1, 14), (x0 + 2, 14), (x1 + 1, 21), (x1 - 1, 21)]), RAMP['vio'], hl=1, sh=1)
    c.dots([(4, 21, 21), (8, 21, 21), (14, 21, 21), (19, 21, 21)])
    c.shade(ell(11.5, 9, 7, 7), RAMP['vio'], hl=2, sh=2)
    c.fill(rect(7, 10, 8, 12), 17)
    c.fill(rect(15, 10, 16, 12), 17)
    c.dot(8, 11, 0); c.dot(16, 11, 0)
    c.dot(9, 4, 21); c.dot(10, 3, 21)
    # 장부
    c.fill(rect(10, 14, 19, 20), 0)
    c.fill(rect(11, 15, 18, 19), 1)
    c.hline(12, 17, 16, 17)
    c.hline(12, 16, 18, 16)
    c.vline(10, 14, 20, 8)
    return c


@reg
def r_moon_debt():
    c = C()
    c.shade(rect(4, 4, 19, 19), RAMP['mau'], hl=1, sh=1)
    c.fill(rect(4, 4, 19, 4), 31)
    # 말린 위·아래
    c.shade(rrect(2, 2, 21, 5, 2), RAMP['vio'], hl=1, sh=1)
    c.shade(rrect(2, 18, 21, 21, 2), RAMP['vio'], hl=1, sh=1)
    c.hline(7, 16, 8, 29); c.hline(7, 14, 10, 29)
    # 초승달 도장
    c.fill(disc(12.5, 14, 3.6), 27)
    c.fill(disc(14, 13, 3.1), 30)
    c.dot(10, 12, 28)
    c.hline(7, 9, 16, 29)
    return c


@reg
def r_coal_tongs():
    c = C()
    # 두 팔(우상 손잡이 -> 좌하 집게 끝)
    c.shade(line((6, 3), (14, 15), 2), RAMP['mau'], hl=1, sh=1)
    c.shade(line((17, 3), (8, 15), 2), RAMP['mau'], hl=1, sh=1)
    c.fill(line((6, 3), (8, 6), 2), 20)
    c.fill(line((17, 3), (15, 6), 2), 20)
    c.fill(disc(11.5, 9, 1.4), 6)
    c.dot(11, 8, 28)
    # 숯
    coal = poly([(6, 16), (10, 15), (14, 16), (16, 19), (13, 22), (8, 22), (5, 19)])
    c.shade(coal, RAMP['org'], hl=1, sh=1)
    c.dots([(8, 18, 25), (9, 19, 27), (12, 20, 22), (7, 20, 22), (11, 17, 24), (13, 18, 24)])
    c.dots([(4, 16, 27), (17, 16, 25), (10, 13, 27)])
    c.fill(rect(7, 15, 8, 16), 30)
    c.fill(rect(13, 15, 14, 16), 30)
    return c


@reg
def r_echo_mold():
    c = C()
    c.shade(disc(14.5, 8.5, 6.5), RAMP['yel'], hl=1, sh=1)
    c.fill(ring(14.5, 8.5, 4.5, 3.8), 26)
    c.fill(rect(14, 6, 15, 11), 26)
    c.fill(ring(9.5, 14.5, 8.2, 6.2), 22)
    c.shade(disc(9.5, 14.5, 6.5), RAMP['yel'], hl=1, sh=1)
    c.fill(ring(9.5, 14.5, 4.5, 3.8), 26)
    c.fill(rect(9, 12, 10, 17), 26)
    # 곰팡이 두 겹(아래 코인 아래쪽 + 위 코인 위쪽)
    m1 = disc(6, 18, 2.6) | disc(9, 19, 2.2) | disc(12, 18, 1.6)
    c.shade(m1, RAMP['lim'], hl=1, sh=1)
    m2 = disc(17, 5, 2) | disc(19, 8, 1.6)
    c.shade(m2, RAMP['lim'], hl=1, sh=1)
    c.dots([(14, 18, 15), (16, 16, 16), (4, 14, 17), (13, 12, 16)])
    c.shade(disc(15, 14, 1.6), RAMP['vio'], hl=1, sh=1)
    return c


@reg
def r_dealer_card():
    c = C()
    card = rrect(2, 5, 21, 18, 1)
    c.shade(card, RAMP['vio'], hl=1, sh=1)
    c.fill(rect(4, 7, 19, 16), 1)
    # 문어 눈 도장
    c.fill(ell(8.5, 11.5, 3.6, 3), 31)
    c.fill(disc(8.5, 11.5, 1.8), 17)
    c.dot(8, 11, 0); c.dot(9, 11, 0); c.dot(8, 12, 0); c.dot(9, 12, 0)
    c.dot(7, 10, 18)
    # 글줄
    c.hline(14, 18, 9, 20)
    c.hline(14, 18, 11, 19)
    c.hline(14, 17, 13, 19)
    c.hline(12, 18, 15, 4)
    return c


@reg
def r_black_envelope():
    c = C()
    c.shade(rect(2, 5, 21, 19), [0, 1, 3, 4], hl=1, sh=1)
    # 덮개 V
    c.stroke((2, 5), (11, 13), 4)
    c.stroke((21, 5), (12, 13), 4)
    c.stroke((2, 19), (9, 12), 3)
    c.stroke((21, 19), (14, 12), 3)
    # 봉인
    c.shade(disc(11.5, 13, 3.6), RAMP['mag'], hl=1, sh=1)
    c.fill(rect(10, 12, 13, 13), 7)
    c.fill(star(11.5, 13, 2.4, 0.8, 4), 17)
    c.dot(10, 11, 10)
    c.dots([(11, 17, 7), (12, 17, 7), (12, 18, 7)])
    return c


@reg
def r_hexed_compass():
    c = C()
    c.shade(disc(11.5, 11.5, 10.5), RAMP['vio'], hl=2, sh=2)
    c.fill(disc(11.5, 11.5, 7.5), 1)
    c.fill(ring(11.5, 11.5, 7.5, 7), 3)
    for x, y in ((11, 2), (12, 2), (11, 21), (12, 21), (2, 11), (2, 12), (21, 11), (21, 12)):
        c.dot(x, y, 27)
    # 눈알
    c.fill(ell(11.5, 11.5, 6, 3.6), 31)
    c.fill(disc(11.5, 11.5, 2.8), 17)
    c.fill(disc(11.5, 11.5, 1.3), 0)
    c.dot(10, 10, 31)
    c.fill(ell(11.5, 11.5, 6, 3.6) & rect(0, 11, 23, 11), 30)
    # 바늘
    c.fill(poly([(18, 3), (16, 6), (19, 7)]), 9)
    c.fill(line((12, 10), (17, 5), 1), 9)
    c.dots([(7, 8, 20), (6, 15, 3), (17, 16, 3)])
    return c


@reg
def r_pawn_ticket():
    c = C()
    t = rect(3, 4, 15, 20)
    for y in range(5, 20, 2):
        t |= rect(16, y, 17, y + 1)
    for y in range(4, 21, 4):
        t |= rect(16, y, 18, y + 1) if y % 8 == 0 else rect(16, y, 17, y + 1)
    t &= ~disc(3, 12, 2.4)
    c.shade(t, RAMP['mau'], hl=1, sh=1)
    c.fill(rect(5, 6, 13, 7), 19)
    c.fill(rect(5, 8, 13, 8), 20)
    c.hline(5, 12, 11, 29); c.hline(5, 10, 13, 29); c.hline(5, 12, 15, 29)
    c.fill(star(11, 17.5, 2, 0.8, 4), 27)
    # 찢긴 자국 조각
    c.dots([(20, 7, 30), (21, 8, 29), (20, 15, 30), (21, 16, 29)])
    return c


# ---------------------------------------------------------------- 이벤트 저주 유물
@reg
def r_lead_boots():
    c = C()
    boot = rect(7, 3, 14, 15) | rrect(4, 14, 20, 20, 2) | rect(7, 14, 17, 15)
    c.shade(boot, RAMP['mau'], hl=1, sh=1)
    c.fill(rect(7, 3, 14, 4), 31)
    c.fill(rect(4, 19, 20, 20), 1)
    c.fill(rect(4, 18, 20, 18), 29)
    # 버클 띠(보라 강조)
    c.fill(rect(7, 8, 14, 9), 4)
    c.fill(rect(7, 8, 14, 8), 20)
    c.fill(rect(10, 8, 11, 9), 27)
    c.dots([(8, 5, 31), (8, 6, 31), (6, 16, 31), (7, 16, 31)])
    c.fill(rect(17, 15, 19, 16), 29)
    return c


@reg
def r_dull_dial():
    c = C()
    knob = disc(11.5, 11.5, 8.5)
    for a in range(0, 360, 45):
        x = 11.5 + 8.6 * math.cos(math.radians(a)); y = 11.5 + 8.6 * math.sin(math.radians(a))
        knob |= disc(round(x), round(y), 1.9)
    knob &= rect(1, 1, 22, 22)
    c.shade(knob, RAMP['mau'], hl=2, sh=2)
    c.fill(disc(11.5, 11.5, 5.5), 29)
    c.fill(disc(11.5, 11.5, 4.5), 30)
    # 녹
    c.dots([(6, 14, 22), (7, 15, 23), (7, 14, 22), (14, 17, 22), (15, 16, 23), (16, 15, 22), (14, 6, 22), (9, 18, 23), (17, 8, 22)])
    # 바늘
    c.fill(line((11, 11), (7, 5), 2), 0)
    c.fill(line((11, 11), (7, 5), 1), 21)
    c.dot(7, 5, 27)
    c.fill(disc(11.5, 11.5, 1.2), 0)
    return c


@reg
def r_tight_glove():
    c = C()
    fist = rrect(5, 6, 18, 16, 1)
    c.shade(fist, RAMP['mau'], hl=1, sh=1)
    for x in (8, 11, 14):
        c.vline(x, 7, 10, 29)
    c.hline(5, 17, 11, 29)
    # 엄지
    c.shade(rrect(3, 11, 12, 15, 1), RAMP['mau'], hl=1, sh=1)
    c.hline(4, 11, 13, 29)
    # 소매(보라)
    c.shade(rect(7, 17, 17, 21), RAMP['vio'], hl=1, sh=1)
    c.hline(7, 17, 18, 21)
    c.hline(8, 16, 20, 4)
    c.dot(5, 7, 31); c.dot(6, 6, 31)
    return c


@reg
def r_rip_off_tag():
    c = C()
    tag = poly([(4, 12), (9, 4), (20, 4), (20, 20), (9, 20)])
    c.shade(tag, RAMP['mau'], hl=1, sh=1)
    c.fill(rect(10, 5, 19, 19), 31)
    c.fill(rect(11, 5, 19, 5), 31)
    c.fill(rect(19, 5, 19, 19), 30)
    c.fill(rect(10, 19, 19, 19), 30)
    c.fill(disc(7, 12, 1.2), 1)
    # 끈
    c.stroke((6, 11), (2, 5), 20)
    c.dots([(2, 4, 20), (1, 3, 19)])
    # 빨간 숫자 99
    nine = ["###", "#.#", "###", "..#", "###"]
    c.fill(glyph(nine, 11, 7), 23)
    c.fill(glyph(nine, 15, 7), 23)
    c.fill(glyph(nine, 11, 7) & rect(0, 0, 23, 7), 24)
    c.fill(glyph(nine, 15, 7) & rect(0, 0, 23, 7), 24)
    c.hline(11, 18, 14, 4)
    c.fill(glyph(["#.#", ".#.", "#.#"], 12, 16), 20)
    c.fill(glyph(["#.#", ".#.", "#.#"], 16, 16), 20)
    return c


@reg
def r_oily_rag():
    c = C()
    rag = poly([(3, 4), (20, 3), (21, 14), (17, 17), (13, 15), (10, 18), (6, 16), (3, 12)])
    c.shade(rag, RAMP['mau'], hl=1, sh=1)
    c.fill(rect(3, 3, 20, 3) & rag, 31)
    # 기름 얼룩
    stain = disc(8, 8, 2.8) | disc(12, 10, 3.6) | disc(9, 12, 2.2) | disc(16, 12, 1.6)
    c.fill(stain & rag, 1)
    c.dots([(8, 7, 20), (9, 7, 21), (12, 9, 19)])
    c.dots([(5, 5, 29), (17, 5, 29), (19, 11, 29)])
    # 물방울
    for x, y in ((8, 20), (14, 21)):
        c.fill(poly([(x, y - 2), (x + 1.5, y), (x + 1.5, y + 1), (x - 1.5, y + 1), (x - 1.5, y)]), 1)
        c.dot(x - 1, y, 20)
    c.dot(11, 19, 1)
    return c


@reg
def r_leaky_canteen():
    c = C()
    body = ell(11.5, 14, 8, 7.5) & rect(0, 6, 23, 23)
    c.shade(body, RAMP['mau'], hl=2, sh=2)
    c.shade(rect(9, 3, 14, 7), RAMP['mau'], hl=1, sh=1)
    c.shade(rect(8, 1, 15, 3), RAMP['vio'], hl=1, sh=1)
    c.fill(ring(11.5, 14, 5.5, 4.5) & rect(0, 8, 23, 20), 29)
    c.fill(line((4, 9), (9, 4), 1), 20)
    # 구멍
    c.fill(disc(15, 15, 1.5), 0)
    c.dot(15, 14, 1)
    # 새는 물
    c.fill(rect(15, 17, 15, 19), 13)
    c.fill(rect(16, 17, 16, 18), 12)
    c.dots([(15, 21, 14), (16, 22, 13), (13, 21, 12), (20, 17, 13)])
    c.fill(rect(15, 21, 15, 21), 13)
    return c


@reg
def r_thin_shell():
    c = C()
    shell = poly([(11.5, 20), (2, 11), (3, 6), (7, 3), (16, 3), (20, 6), (21, 11)])
    c.shade(shell, RAMP['mau'], hl=1, sh=1)
    c.fill(rect(8, 17, 15, 19), 29)
    # 결
    for x in (6, 9, 12, 15, 18):
        c.stroke((11, 19), (x, 5), 29)
    c.fill(rect(10, 18, 13, 20), 29)
    # 금
    crack = [(13, 3), (12, 6), (14, 8), (12, 11), (14, 14)]
    for a, b in zip(crack, crack[1:]):
        c.stroke(a, b, 0)
    c.dots([(15, 14, 20), (11, 12, 20), (13, 15, 19)])
    c.dot(5, 7, 31); c.dot(6, 5, 31)
    return c


@reg
def r_blocked_slot():
    c = C()
    c.shade(rect(3, 3, 20, 20), RAMP['vio'], hl=1, sh=1)
    c.fill(rect(5, 5, 18, 18), 0)
    c.fill(rect(5, 5, 18, 5), 1)
    # 판자 X
    for p0, p1 in (((1, 5), (22, 18)), ((1, 18), (22, 5))):
        pass
    p1 = poly([(2, 5), (5, 2), (21, 18), (18, 21)])
    p2 = poly([(18, 2), (21, 5), (5, 21), (2, 18)])
    c.shade(p1, RAMP['org'], hl=1, sh=1)
    c.shade(p2, RAMP['org'], hl=1, sh=1)
    c.stroke((4, 3), (19, 18), 25)
    c.stroke((19, 3), (4, 18), 25)
    c.fill(disc(11.5, 11.5, 1.5), 22)
    c.dots([(11, 11, 31), (4, 4, 31), (19, 19, 31), (19, 4, 31), (4, 19, 31)])
    return c


@reg
def r_tax_stamp():
    c = C()
    # 손잡이
    c.shade(rrect(5, 1, 12, 8, 2), RAMP['vio'], hl=1, sh=1)
    c.shade(rect(7, 8, 10, 10), RAMP['mau'], hl=1, sh=1)
    c.shade(rect(3, 10, 14, 12), RAMP['mau'], hl=1, sh=1)
    # 찍힌 자국(별 + 사선)
    c.shade(disc(15.5, 16.5, 6.2), RAMP['mag'], hl=1, sh=1)
    c.fill(disc(15.5, 16.5, 4.8), 6)
    c.fill(star(15.5, 16.5, 4.4, 1.9, 5), 27)
    c.fill(line((10, 21), (21, 12), 2), 9)
    c.fill(line((10, 21), (21, 12), 1), 10)
    return c


ORDER_D = ['debt_octopus', 'moon_debt', 'coal_tongs', 'echo_mold', 'dealer_card', 'black_envelope',
           'hexed_compass', 'pawn_ticket', 'lead_boots', 'dull_dial', 'tight_glove', 'rip_off_tag',
           'oily_rag', 'leaky_canteen', 'thin_shell', 'blocked_slot', 'tax_stamp']

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))

if __name__ == '__main__':
    items = []
    for k in ORDER_D:
        c = R[k]()
        assert not c.edge_touch(), k
        im = c.finish()
        p = os.path.join(ROOT, 'assets', 'relics', 'relic_%s.png' % k)
        save_asset(im, p, 'relic')
        errs = pxlib.check_png(p, 24, 24)
        assert not errs, (k, errs)
        items.append((k, im))
    os.makedirs(os.path.join(ROOT, 'out', 'art'), exist_ok=True)
    pxlib.contact_sheet([i for _, i in items], [k for k, _ in items], scale=6, cols=6).save(
        os.path.join(ROOT, 'out', 'art', 'missing_relics_b.png'))
    for n, s in enumerate(mock_bg_sheet(items, scale=1, cols=17)):
        s.save(os.path.join(ROOT, 'out', 'art', 'missing_relics_b_1x_%d.png' % n))
    print(len(items))
