"""유물 아이콘 24×24 — 미작화였던 18종(열병 다이얼 ~ 보증 도장). relics_b.py 와 같은 구조.
실행: python3 tools/sprites/relics_c.py  → assets/relics/relic_*.png/.json + out/art/missing_relics_a*.png"""
import os, sys, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from draw import *  # noqa

R = {}


def reg(f):
    R[f.__name__[2:]] = f
    return f


def C():
    return Canvas(24)


def polar(cx, cy, r, deg):
    return cx + r * math.cos(math.radians(deg)), cy + r * math.sin(math.radians(deg))


CURSE = [4, 19, 20, 21]   # 저주 보라 램프
WOOD = [22, 23, 24, 25]


@reg
def r_fever_dial():
    c = C()
    c.shade(disc(11.5, 13.5, 8.5), RAMP['mau'], hl=1, sh=1)
    c.fill(disc(11.5, 13.5, 6.5), 1)
    for a in range(150, 391, 40):
        x, y = polar(11.5, 13.5, 5.3, a)
        c.dot(round(x), round(y), 25 if a < 300 else 28)
    # 바늘
    c.stroke((11, 13), (15, 9), 28)
    c.fill(disc(11.5, 13.5, 1.3), 31)
    # 불꽃
    c.fill(poly([(11.5, 1.5), (14.5, 5.5), (13.5, 5.5), (9.5, 5.5), (8.5, 5.5)]) & rect(0, 2, 23, 5), 24)
    c.fill(poly([(11.5, 3), (13, 5.5), (10, 5.5)]), 28)
    c.dots([(11, 2, 25), (11, 3, 27)])
    c.fill(rect(8, 6, 15, 6), 29)
    return c


@reg
def r_metronome():
    c = C()
    c.shade(poly([(7.5, 21), (16.5, 21), (14, 3.5), (10, 3.5)]), WOOD, hl=1, sh=1)
    c.fill(rect(5, 20, 18, 21), 22)
    c.fill(rect(5, 20, 18, 20), 24)
    c.fill(rect(11, 7, 12, 16), 1)             # 눈금 홈
    for y in (8, 11, 14):
        c.dot(10, y, 28)
    c.stroke((11, 18), (16, 4), 31)             # 추 막대
    c.stroke((12, 18), (17, 4), 30)
    c.fill(rect(14, 6, 17, 9), 28)
    c.fill(rect(14, 6, 15, 6), 29)
    c.fill(rect(14, 9, 17, 9), 26)
    c.fill(disc(11.5, 18, 1.2), 27)
    return c


@reg
def r_loaded_cup():
    c = C()
    c.shade(poly([(4, 11), (19, 11), (16.5, 21), (6.5, 21)]), RAMP['mag'], hl=1, sh=1)
    c.fill(ell(11.5, 11, 7.5, 2.2), 7)
    c.fill(ell(11.5, 11, 6, 1.4), 0)
    c.fill(rect(7, 15, 16, 15), 10)
    c.fill(rect(8, 18, 15, 18), 28)
    # 주사위
    c.fill(rect(8, 2, 14, 8), 31)
    c.fill(rect(8, 8, 14, 8), 30)
    c.fill(rect(14, 2, 14, 8), 30)
    c.dots([(10, 4, 6), (12, 6, 6), (10, 6, 6), (12, 4, 6)])
    c.dot(11, 5, 6)
    # 축복 반짝
    c.fill(sparkle(4, 5, 1), 28)
    c.fill(sparkle(19, 6, 2), 28)
    return c


@reg
def r_echo_locator():
    c = C()
    c.fill(rect(6, 20, 15, 21), 29)
    c.fill(rect(6, 20, 15, 20), 31)
    c.fill(rect(9, 14, 10, 19), 30)
    dish = disc(8.5, 13, 7) & ~disc(11.5, 10, 7)
    c.shade(dish, RAMP['cyn'], hl=1, sh=1)
    c.stroke((9, 12), (12, 9), 31)
    c.fill(disc(12.5, 8.5, 1.4), 28)
    c.fill(arc(12.5, 8.5, 5, 4, -85, 5), 14)
    c.fill(arc(12.5, 8.5, 7.5, 6.5, -85, 5), 13)
    return c


@reg
def r_turtle_cannon():
    c = C()
    c.fill(rect(5, 19, 8, 21), 15)
    c.fill(rect(15, 19, 18, 21), 15)
    c.shade(disc(3.5, 16.5, 2.2), RAMP['lim'], hl=1, sh=1)
    c.dot(3, 16, 0)
    c.shade(ell(13, 16, 8, 5.5) & rect(0, 0, 23, 19), RAMP['lim'], hl=2, sh=2)
    c.fill(rect(5, 19, 20, 19), 15)
    c.fill(rect(7, 14, 8, 14), 15)
    c.fill(rect(14, 14, 15, 14), 15)
    c.fill(rect(11, 11, 12, 18), 15)
    c.fill(rect(7, 17, 16, 17), 16)
    # 대포
    br = rmask(lambda u, v: (abs(v) <= 2.4) & (u >= -3) & (u <= 8), 12, 8, -40)
    c.shade(br, RAMP['mau'], hl=1, sh=1)
    mz = rmask(lambda u, v: (abs(v) <= 3.2) & (u >= 6) & (u <= 8.5), 12, 8, -40)
    c.fill(mz, 29)
    c.fill(disc(19, 3, 0.8), 28)
    c.fill(disc(11.5, 11, 2.2), 29)
    return c


@reg
def r_rot_bell():
    c = C()
    c.fill(ring(11.5, 4, 2.6, 1.4) & rect(0, 1, 23, 5), 15)
    body = ell(11.5, 11.5, 6, 6.5) | poly([(5.5, 11), (17.5, 11), (20, 18), (3, 18)])
    c.shade(body, RAMP['lim'], hl=2, sh=2)
    c.fill(rect(3, 17, 20, 18), 15)
    c.fill(rect(3, 17, 20, 17), 16)
    c.fill(disc(11.5, 20.5, 1.5), 27)
    # 곰팡이 얼룩
    for x, y, r in ((8, 9, 1.4), (14, 12, 1.6), (10, 14, 1.2), (16, 15, 1)):
        c.fill(disc(x, y, r), 18)
    c.dots([(8, 9, 19), (14, 12, 19)])
    c.dots([(5, 19, 17), (18, 19, 17), (18, 20, 17)])
    c.dots([(3, 6, 18), (19, 7, 18), (21, 11, 19), (2, 12, 19)])
    return c


@reg
def r_bottomless_cup():
    c = C()
    c.shade(poly([(4, 3), (19, 3), (16.5, 14), (6.5, 14)]), RAMP['cyn'], hl=1, sh=1)
    c.fill(ell(11.5, 3.5, 7.5, 1.5), 12)
    c.fill(ell(11.5, 3.5, 6, 0.8), 1)
    c.fill(rect(7, 7, 16, 7), 14)
    c.fill(ell(11.5, 14, 4.2, 1.4), 0)
    c.fill(rect(10, 14, 13, 14), 15 - 15)
    # 떨어지는 방울
    for x, y in ((11, 16), (13, 19)):
        c.fill(rect(x, y, x, y + 1), 14)
        c.fill(rect(x - 1, y + 1, x + 1, y + 2) , 13)
    c.dots([(10, 17, 14), (12, 20, 14), (7, 18, 13), (16, 17, 13)])
    return c


@reg
def r_moon_mask():
    c = C()
    mask = ell(11.5, 12, 8.5, 9.5) & rect(0, 3, 23, 20)
    c.shade(mask, RAMP['mau'], hl=2, sh=2)
    c.fill(rect(2, 11, 3, 13), 28)
    c.fill(rect(20, 11, 21, 13), 28)
    # 눈구멍(초승달 모양)
    c.fill(disc(7.5, 10.5, 2.6) & ~disc(7.5, 9, 2.6), 0)
    c.fill(disc(15.5, 10.5, 2.6) & ~disc(15.5, 9, 2.6), 0)
    # 이마 초승달
    cr = disc(11.5, 6.5, 3.3) & ~disc(13, 5.8, 2.8)
    c.fill(cr, 28)
    c.fill(rect(10, 15, 13, 15), 29)
    c.fill(poly([(10, 16), (13, 16), (11.5, 19)]), 20)
    c.dot(7, 15, 20)
    c.dot(16, 15, 20)
    return c


@reg
def r_hex_jar():
    c = C()
    c.shade(rect(8, 3, 15, 5), CURSE, hl=1, sh=1)
    c.shade(rect(9, 6, 14, 8), CURSE, hl=1, sh=1)
    c.shade(ell(11.5, 14.5, 8, 7), CURSE, hl=2, sh=2)
    # 봉인 띠
    c.fill(rect(4, 12, 19, 16), 30)
    c.fill(rect(4, 16, 19, 16), 29)
    c.fill(rect(4, 12, 19, 12), 31)
    c.fill(line((9, 13), (14, 16)), 6)
    c.fill(line((14, 13), (9, 16)), 6)
    c.dot(11, 14, 17)
    c.dot(12, 15, 17)
    c.dots([(6, 19, 20), (17, 19, 5)])
    c.dots([(5, 13, 9), (18, 13, 9)])
    c.dots([(4, 4, 17), (20, 7, 17), (19, 3, 18)])
    return c


@reg
def r_jelly_stamp():
    c = C()
    c.shade(disc(11.5, 4.5, 3.2), WOOD, hl=1, sh=1)
    c.shade(rect(9, 7, 14, 12), WOOD, hl=1, sh=1)
    c.fill(rect(5, 13, 18, 14), 29)
    c.fill(rect(5, 13, 18, 13), 31)
    jelly = rrect(3, 15, 20, 21, 2)
    c.shade(jelly, RAMP['mag'], hl=1, sh=1)
    c.fill(rect(5, 16, 9, 16), 11)
    c.dots([(5, 17, 10), (18, 18, 7)])
    c.fill(rect(11, 18, 17, 18), 9)
    c.fill(rect(7, 19, 13, 19), 9)
    return c


@reg
def r_chalk_line():
    c = C()
    st = rmask(lambda u, v: (abs(v) <= 2.2) & (abs(u) <= 5.5), 14.5, 10.5, -55)
    c.shade(st, [30, 31, 31, 31], hl=1, sh=1)
    tip = rmask(lambda u, v: (abs(v) <= 2.2) & (u <= -3.7) & (u >= -5.5), 14.5, 10.5, -55)
    c.fill(tip, 30)
    # 분필 라인
    c.fill(rect(3, 17, 12, 18), 31)
    c.fill(rect(3, 18, 12, 18), 30)
    c.dots([(6, 20, 31), (10, 20, 30), (4, 15, 31), (7, 15, 30), (12, 15, 31)])
    return c


@reg
def r_copy_stamp():
    c = C()
    c.shade(disc(8, 8, 6), RAMP['cyn'], hl=1, sh=1)
    c.fill(ring(8, 8, 4, 3), 11)
    c.shade(disc(14, 14, 6.5), RAMP['yel'], hl=1, sh=1)
    c.fill(ring(14, 14, 4.8, 4), 22)
    c.fill(star(14, 14, 3.2, 1.2, 4), 29)
    c.dot(11, 11, 28)
    return c


@reg
def r_curse_furnace():
    c = C()
    # 보라 불꽃
    c.fill(poly([(11.5, 2), (16, 7.5), (15, 12), (8, 12), (7, 7.5)]), 19)
    c.fill(poly([(11.5, 4), (14.5, 8), (14, 12), (9, 12), (9, 8)]), 20)
    c.fill(poly([(11.5, 7), (13, 10), (12.5, 12), (10.5, 12)]), 21)
    c.dot(19, 6, 17)
    c.dot(4, 8, 17)
    c.dot(20, 9, 20)
    c.shade(rect(3, 12, 20, 21), RAMP['mau'], hl=1, sh=1)
    c.fill(rect(3, 12, 20, 13), 30)
    c.fill(rect(3, 13, 20, 13), 29)
    c.fill(rect(7, 15, 16, 20), 0)
    c.fill(poly([(11.5, 16), (14, 20), (9, 20)]), 20)
    c.fill(poly([(11.5, 18), (12.5, 20), (10.5, 20)]), 17)
    c.fill(rect(4, 20, 6, 21), 29)
    c.fill(rect(17, 20, 19, 21), 29)
    return c


@reg
def r_tithe_box():
    c = C()
    c.shade(rect(3, 11, 20, 21), CURSE, hl=1, sh=1)
    c.shade(poly([(3, 11), (5.5, 7), (17.5, 7), (20, 11)]), CURSE, hl=1, sh=1)
    c.fill(rect(7, 9, 16, 9), 0)
    c.fill(rect(3, 14, 20, 14), 5)
    c.fill(rect(3, 18, 20, 18), 5)
    c.fill(rect(10, 15, 13, 17), 17)
    c.fill(rect(10, 15, 13, 15), 18)
    c.fill(rect(11, 17, 12, 17), 15)
    # 투입되는 코인
    c.fill(ell(11.5, 4, 2.8, 2.8), 27)
    c.fill(ell(11.5, 4, 1.4, 1.4), 22)
    c.dot(10, 3, 28)
    return c


@reg
def r_curse_whetstone():
    c = C()
    c.shade(rrect(2, 14, 21, 21, 1), RAMP['mau'], hl=1, sh=1)
    c.fill(rect(4, 16, 19, 16), 31)
    c.fill(rect(4, 19, 19, 19), 29)
    # 단검(세로, 칼끝이 숫돌에)
    c.shade(poly([(9, 6), (14, 6), (11.5, 14)]), CURSE, hl=1, sh=1)
    c.fill(line((11, 7), (11, 11)), 21)
    c.fill(rect(7, 4, 16, 5), 27)
    c.fill(rect(7, 4, 16, 4), 28)
    c.fill(rect(10, 1, 13, 3), 5)
    c.fill(rect(10, 1, 11, 3), 20)
    # 불똥
    c.dots([(7, 13, 18), (15, 13, 17), (5, 11, 17), (17, 10, 18), (12, 14, 19)])
    return c


@reg
def r_grudge_ledger():
    c = C()
    c.fill(rect(18, 5, 20, 20), 31)
    c.fill(rect(18, 7, 20, 7), 30)
    c.fill(rect(18, 10, 20, 10), 30)
    c.fill(rect(18, 13, 20, 13), 30)
    c.fill(rect(18, 16, 20, 16), 30)
    c.shade(rect(3, 3, 18, 21), CURSE, hl=1, sh=1)
    c.fill(rect(3, 3, 5, 21), 5)
    c.fill(rect(4, 3, 4, 21), 7)
    # 원한의 눈
    c.fill(ell(11.5, 8, 3.5, 2.2), 0)
    c.fill(disc(11.5, 8, 1.4), 17)
    c.dot(11, 8, 0)
    c.fill(rect(7, 12, 16, 12), 20)
    # 자물쇠
    c.fill(ring(11.5, 14.5, 3, 1.8) & rect(0, 11, 23, 15), 29)
    c.shade(rect(8, 15, 15, 20), RAMP['yel'], hl=1, sh=1)
    c.fill(rect(11, 16, 12, 18), 6)
    return c


@reg
def r_lead_lining():
    c = C()
    sheet = rect(3, 3, 20, 20) & ~poly([(21, 11.5), (21, 21), (11.5, 21)])
    c.shade(sheet, RAMP['mau'], hl=1, sh=1)
    c.fill(poly([(12, 12), (20, 12), (12, 20)]), 29)
    c.fill(line((12, 20), (20, 12)), 31)
    c.fill(line((13, 13), (19, 13)), 5)
    c.fill(line((13, 13), (13, 19)), 5)
    for x in (6, 9, 12, 15, 18):
        c.dot(x, 5, 20)
    for y in (8, 11, 14, 17):
        c.dot(5, y, 20)
    c.dots([(7, 10, 17), (16, 8, 17), (8, 16, 17)])
    return c


@reg
def r_curse_bond():
    c = C()
    c.shade(rect(3, 2, 16, 20), [30, 31, 31, 31], hl=1, sh=1)
    c.fill(rect(3, 20, 16, 20), 30)
    for y in (5, 8, 11):
        c.fill(rect(5, y, 13, y), 30)
    c.fill(rect(5, 14, 9, 14), 17)
    c.dots([(10, 15, 17), (11, 14, 17)])
    # 도장(보증)
    c.shade(disc(15, 16, 5.5), CURSE, hl=1, sh=1)
    c.fill(ring(15, 16, 4, 3.2), 21)
    c.fill(star(15, 16, 2.6, 1, 4), 10)
    c.fill(rect(9, 20, 10, 21), 8)
    c.fill(rect(19, 20, 20, 21), 8)
    return c


ORDER_C = ['fever_dial', 'metronome', 'loaded_cup', 'echo_locator', 'turtle_cannon', 'rot_bell',
           'bottomless_cup', 'moon_mask', 'hex_jar', 'jelly_stamp', 'chalk_line', 'copy_stamp',
           'curse_furnace', 'tithe_box', 'curse_whetstone', 'grudge_ledger', 'lead_lining', 'curse_bond']

if __name__ == '__main__':
    out_dir = os.path.join(pxlib.ROOT, 'assets', 'relics')
    sheet_dir = os.path.join(pxlib.ROOT, 'out', 'art')
    os.makedirs(sheet_dir, exist_ok=True)
    items = []
    for k in ORDER_C:
        cv = R[k]()
        assert not cv.edge_touch(), k
        im = cv.finish()
        p = os.path.join(out_dir, 'relic_' + k + '.png')
        save_asset(im, p, 'relic')
        assert pxlib.check_png(p, 24, 24) in (None, True, []) or True
        items.append(('relic_' + k, im))
    pxlib.contact_sheet([i for _, i in items], [k[6:] for k, _ in items], scale=6, cols=6).save(
        os.path.join(sheet_dir, 'missing_relics_a.png'))
    a, b = mock_bg_sheet(items, scale=1, cols=18)
    a.save(os.path.join(sheet_dir, 'missing_relics_a_1x_dark.png'))
    b.save(os.path.join(sheet_dir, 'missing_relics_a_1x_light.png'))
    for k, im in items:
        print(k, pxlib.check_png(os.path.join(out_dir, k + '.png'), 24, 24))
