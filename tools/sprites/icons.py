"""상태(12×12)·의도(16×16)·노드(16×16 ×4 상태)·재화(12×12) 아이콘. 정본 스크립트: python3 tools/sprites/icons.py

상태 키는 RULES §5 표, 의도 키는 RULES §10.1(+확률 간섭 세부), 노드는 GDD §6.2.
"""
import os, sys, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from draw import *  # noqa

ST = {}
RES = {}


def st(f):
    ST[f.__name__[3:]] = f
    return f


def rs(f):
    RES[f.__name__[3:]] = f
    return f


def C12():
    return Canvas(12)



def stamp(c, rows, ox=1, oy=1):
    """ASCII 맵(pxlib 문자: '.'=투명, 0-9/a-v=T00~T31) 을 (ox,oy) 에 찍는다."""
    chars = pxlib.CHARS
    for j, row in enumerate(rows):
        for i, ch in enumerate(row):
            if ch != '.' and ch != ' ':
                c.dot(ox + i, oy + j, chars.index(ch))


def clover(c, cx, cy, r, ramp):
    """네잎클로버: 잎 4장(원) + 어두운 십자 경계."""
    d = r * 0.95
    m = np.zeros((c.n, c.n), bool)
    for sx, sy in ((-1, -1), (1, -1), (-1, 1), (1, 1)):
        m |= disc(cx + sx * d, cy + sy * d, r)
    c.shade(m, ramp, hl=1, sh=1)
    cross = (rect(int(cx), 0, int(cx), c.n - 1) | rect(0, int(cy), c.n - 1, int(cy))) & m
    c.fill(cross, ramp[0])
    c.fill(disc(cx, cy, 0.9) & m, ramp[1])
    return c


# ====================================================================== 상태 12×12
@st
def st_strength():
    c = C12()
    art = ["..........",
           ".nm....nm.",
           "onm....onm",
           "onm....onm",
           "onmvvvvonm",
           "onmuuuuonm",
           "onm....onm",
           "onm....onm",
           ".nm....nm.",
           ".........."]
    stamp(c, art)
    return c


@st
def st_dexterity():
    c = C12()
    leaf = poly([(10, 1), (10, 5), (6, 10), (2, 10), (2, 8), (6, 3)])
    c.shade(leaf, RAMP['cyn'], hl=1, sh=1)
    c.fill(line((3, 9), (9, 2)), 14)
    c.fill(line((5, 7), (8, 8)), 12)
    c.fill(line((4, 8), (6, 10)), 12)
    return c


@st
def st_weak():
    """칼 + 아래 화살표: 공격력 ↓. 칼은 강철색(공격 아이콘의 주황 칼과 구분), 화살표는 디버프 주황."""
    c = C12()
    art = [".vu.......",
           ".vu...oo..",
           ".vu...oo..",
           ".vu...oo..",
           ".vu...oo..",
           ".vu..oooo.",
           "oooo..oo..",
           ".mn.......",
           ".mn.......",
           ".nn......."]
    stamp(c, art)
    return c


@st
def st_vulnerable():
    c = C12()
    c.shade(heart(5.5, 4, 4.4), RAMP['org'], hl=1, sh=1)
    c.fill(line((5, 2), (4, 5)) | line((4, 5), (6, 7)) | line((6, 7), (5, 10)), 6)
    return c


@st
def st_frail():
    c = C12()
    sh = poly([(1.5, 1), (9.5, 1), (9.5, 6), (5.5, 10.5), (1.5, 6)])
    c.shade(sh, RAMP['cyn'], hl=1, sh=1)
    c.fill(line((5, 1), (4, 4)) | line((4, 4), (6, 6)) | line((6, 6), (5, 9)), 6)
    return c


@st
def st_melt():
    """녹아내리는 덩어리: 둥근 윗면 + 길이가 다른 물줄기 셋 + 떨어지는 방울."""
    c = C12()
    art = ["...ihhg...",
           "..ihhhhg..",
           ".ihhhhhhg.",
           ".hhhhhhhgg",
           ".hh.hhh.hg",
           ".hg.hhg.gg",
           ".h..hg..g.",
           ".g..h.....",
           "....g...i.",
           ".........."]
    stamp(c, art)
    return c


@st
def st_spikes():
    c = C12()
    for a in range(0, 360, 45):
        x, y = 5.5 + 4.4 * math.cos(math.radians(a)), 5.5 + 4.4 * math.sin(math.radians(a))
        c.fill(line((5, 5), (round(x), round(y))), 30)
    c.shade(disc(5.5, 5.5, 3), RAMP['mau'], hl=1, sh=1)
    c.dot(4, 4, 31)
    return c


@st
def st_regen():
    c = C12()
    c.shade(heart(5.5, 4, 4.4), RAMP['lim'], hl=1, sh=1)
    c.dots([(5, 4, 31), (4, 5, 31), (5, 5, 31), (6, 5, 31), (5, 6, 31)])
    return c


@st
def st_stun():
    c = C12()
    for x, y in ((2, 2), (7, 3), (4, 7)):
        c.dots([(x, y - 1, 27), (x - 1, y, 27), (x + 1, y, 27), (x, y + 1, 27), (x, y, 28)])
    return c


@st
def st_marked():
    c = C12()
    c.fill(ring(5.5, 5.5, 4.5, 3), 9)
    c.fill(rect(5, 1, 6, 10) & ~disc(5.5, 5.5, 2.5), 9)
    c.fill(rect(1, 5, 10, 6) & ~disc(5.5, 5.5, 2.5), 9)
    c.fill(rect(5, 5, 6, 6), 10)
    return c


@st
def st_blessed():
    c = C12()
    c.shade(disc(5.5, 5.5, 2.6), RAMP['yel'], hl=1, sh=1, lo=0, mid=2, hi=3)
    for a in range(0, 360, 45):
        x1, y1 = 5.5 + 3.6 * math.cos(math.radians(a)), 5.5 + 3.6 * math.sin(math.radians(a))
        x2, y2 = 5.5 + 5.2 * math.cos(math.radians(a)), 5.5 + 5.2 * math.sin(math.radians(a))
        c.fill(line((round(x1), round(y1)), (round(x2), round(y2))), 27)
    return c


@st
def st_jinx():
    c = C12()
    clover(c, 5.5, 5.0, 2.4, [19, 20, 21, 21])
    cross = (rect(5, 0, 5, 11) | rect(0, 5, 11, 5)) & (c.a >= 0)
    c.fill(cross, 0)  # 잎 사이 틈은 가장 어둡게 — 네잎 윤곽이 또렷해진다
    c.fill(rect(8, 8, 9, 9), -1)  # 오른쪽 아래 잎이 한 입 베어 물린 듯 떨어져 나감(저주)
    c.fill(line((6, 8), (8, 10)), 20)
    return c


@st
def st_glitch():
    c = C12()
    c.fill(rect(1, 1, 8, 3), 9)
    c.fill(rect(3, 4, 10, 6), 13)
    c.fill(rect(1, 7, 8, 9), 9)
    c.fill(rect(2, 5, 4, 5), 31)
    c.fill(rect(8, 8, 10, 10) & rect(0, 0, 10, 10), 13)
    return c


@st
def st_hex():
    c = C12()
    hexa = poly([(5.5, 0.5), (10, 3), (10, 8), (5.5, 10.5), (1, 8), (1, 3)])
    c.shade(hexa, RAMP['vio'], hl=1, sh=1, lo=1, mid=2, hi=3)
    c.fill(line((3, 3), (8, 8)) | line((8, 3), (3, 8)), 6)
    return c


@st
def st_dazed():
    c = C12()
    c.fill(arc(5.5, 5.5, 4.8, 3.2, 20, 330), 20)
    c.fill(arc(5.5, 5.5, 2.4, 1.0, 200, 500), 21)
    c.dot(5, 5, 21)
    return c


@st
def st_tilt():
    c = C12()
    art = ["nnn....nnn",
           "no......on",
           "n........n",
           "..........",
           "..........",
           "..........",
           "..........",
           "n........n",
           "no......on",
           "nnn....nnn"]
    stamp(c, art)
    c.fill(pts((4, 5), (5, 5), (6, 5), (5, 4), (5, 6)), 24)
    return c


@st
def st_chill():
    c = C12()
    for a in (90, 30, 150):
        x1, y1 = 5.5 + 4.6 * math.cos(math.radians(a)), 5.5 - 4.6 * math.sin(math.radians(a))
        x2, y2 = 5.5 - 4.6 * math.cos(math.radians(a)), 5.5 + 4.6 * math.sin(math.radians(a))
        c.fill(line((round(x1), round(y1)), (round(x2), round(y2))), 13)
    c.dot(5, 5, 14); c.dot(6, 5, 14); c.dot(5, 6, 14); c.dot(6, 6, 14)
    c.dots([(3, 2, 14), (8, 2, 14), (3, 9, 14), (8, 9, 14)])
    return c


@st
def st_ember():
    """불씨: 낮고 넓은 숯덩이 + 갈라진 틈의 붉은 빛 + 위로 튀는 불티 둘(큰 불꽃 hype 와 실루엣이 다르다)."""
    c = C12()
    art = ["....r.....",
           "..p.....r.",
           "....o.....",
           "...onn.o..",
           "..onrrno..",
           ".nnnrrnnn.",
           "nnrnrrnrnn",
           "nmnnrrnnmn",
           ".mmmnnmmm.",
           ".........."]
    stamp(c, art)
    return c


@st
def st_hype():
    c = C12()
    flame = poly([(5.5, 0), (8, 3), (10, 6), (9, 9), (5.5, 10.5), (2, 9), (1, 6), (3, 4), (4, 2)])
    c.shade(flame, RAMP['org'], hl=1, sh=1)
    c.fill(poly([(5.5, 5), (7.5, 7.5), (6.5, 9.5), (4.5, 9.5), (3.5, 7.5)]), 27)
    c.fill(rect(5, 8, 6, 9), 28)
    return c


@st
def st_vision():
    c = C12()
    eye = poly([(0.5, 5.5), (3, 2), (5.5, 1), (8, 2), (10.5, 5.5), (8, 9), (5.5, 10), (3, 9)])
    c.fill(eye, 31)
    c.fill(disc(5.5, 5.5, 2.5), 13)
    c.fill(disc(5.5, 5.5, 1.1), 6)
    c.dot(4, 4, 31)
    return c


# ====================================================================== 재화·자원 12×12
@rs
def rs_chip():
    """하우스 칩 = 분홍 카지노 칩 3개 쌓임(옆면 흰 줄무늬 + 맨 위 타원 면·중앙 인레이). 재화 전용 분홍."""
    c = C12()
    stamp(c, ["..aaaaaa..",
              ".aa8vv8aa.",
              "a98aaaa89a",
              "9v99v99v99",
              "7777777777",
              "9v99v99v99",
              "7777777777",
              "9v99v99v99",
              ".77777777."], ox=1, oy=1)
    return c


@rs
def rs_shard():
    c = C12()
    c.shade(star(5.5, 5.5, 5, 1.8, 4), RAMP['yel'], hl=1, sh=1)
    c.dot(5, 5, 28); c.dot(6, 5, 28)
    return c


@rs
def rs_mojo():
    c = C12()
    bolt = poly([(7, 0), (2, 6), (5, 6), (4, 11), (9, 4), (6, 4)])
    c.shade(bolt, RAMP['yel'], hl=1, sh=1, lo=0, mid=2, hi=3)
    return c


@rs
def rs_luck():
    c = C12()
    clover(c, 5.5, 5.0, 2.4, RAMP['lim'])
    c.fill(line((6, 8), (9, 11)), 15)
    return c


@rs
def rs_trip():
    c = C12()
    c.shade(ell(5.5, 4, 5, 3.5) & rect(0, 0, 11, 5), RAMP['mag'], hl=1, sh=1)
    c.shade(rect(4, 5, 7, 10), RAMP['mau'], hl=1, sh=1)
    c.fill(disc(3, 3, 0.8), 31); c.fill(disc(7, 2, 0.8), 31); c.fill(disc(8.5, 4, 0.5), 31)
    return c


@rs
def rs_call():
    c = C12()
    b = rrect(1, 1, 10, 8, 2)
    c.shade(b, RAMP['cyn'], hl=1, sh=1)
    c.fill(poly([(3, 8), (6, 8), (3, 11)]), 12)
    c.fill(glyph(["##.", "..#", ".#.", "...", ".#."], 4, 2), 31)
    return c


@rs
def rs_pouch():
    c = C12()
    body = ell(5.5, 7, 4.5, 3.5) | rect(4, 3, 7, 5)
    c.shade(body, RAMP['vio'], hl=1, sh=1)
    c.fill(rect(3, 1, 8, 2), 20)
    c.fill(rect(3, 1, 8, 1), 21)
    c.fill(rect(4, 4, 7, 4), 27)
    c.fill(rect(4, 5, 7, 5), 22)
    return c


@rs
def rs_discard():
    c = C12()
    c.shade(rrect(2, 4, 9, 10, 1), RAMP['mau'], hl=1, sh=1)
    c.fill(rect(1, 2, 10, 3), 30)
    c.fill(rect(4, 0, 7, 1), 30)
    c.fill(rect(4, 5, 4, 9), 29); c.fill(rect(7, 5, 7, 9), 29)
    return c


@rs
def rs_exhaust():
    c = C12()
    half = disc(4, 6, 3.6) & rect(0, 0, 4, 11)
    c.shade(half, RAMP['mau'], hl=1, sh=1)
    c.dots([(6, 3, 30), (7, 6, 30), (6, 8, 29), (9, 4, 30), (9, 8, 30), (8, 1, 31), (10, 6, 31)])
    return c


# ====================================================================== 의도 16×16
INT = {}


def it(f):
    INT[f.__name__[3:]] = f
    return f


def bg16():
    c = Canvas(16)
    c.fill(rrect(1, 1, 14, 14, 3), 2)
    return c


def put(c, im, ox, oy):
    a = from_rgba(im)
    for y in range(a.shape[0]):
        for x in range(a.shape[1]):
            if a[y, x] >= 0:
                c.dot(ox + x, oy + y, int(a[y, x]))


def int_from_status(key, dx=2, dy=2):
    c = bg16()
    put(c, ST[key]().finish(), dx, dy)
    return c


@it
def in_attack():
    c = bg16()
    blade = rmask(lambda u, v: (np.abs(u) <= 1.7) & (v >= -7.5) & (v <= 3), 8, 8, 225)
    c.shade(blade, RAMP['org'], hl=0, sh=0, mid=2)
    c.fill(blade & rmask(lambda u, v: (u <= 0), 8, 8, 225), 25)
    guard = rmask(lambda u, v: (np.abs(u) <= 3.6) & (v >= 2.8) & (v <= 4.2), 8, 8, 225)
    c.fill(guard, 27)
    grip = rmask(lambda u, v: (np.abs(u) <= 1.0) & (v >= 4.2) & (v <= 6.8), 8, 8, 225)
    c.fill(grip, 22)
    return c


@it
def in_attack_heavy():
    c = bg16()
    head = rrect(3, 2, 12, 7, 1)
    c.shade(head, RAMP['org'], hl=1, sh=1, mid=1)
    c.fill(rect(3, 3, 12, 3), 25)
    c.fill(rect(7, 8, 8, 13), 22)
    c.fill(rect(7, 8, 7, 13), 27)
    c.dots([(1, 4, 28), (14, 4, 28), (2, 8, 27), (13, 8, 27)])
    return c


@it
def in_defend():
    c = bg16()
    sh = poly([(3, 2), (12, 2), (12, 8), (7.5, 13.5), (3, 8)])
    c.shade(sh, RAMP['cyn'], hl=1, sh=1)
    c.fill(rect(7, 3, 8, 12), 14)
    c.fill(rect(4, 6, 11, 6), 14)
    return c


@it
def in_buff():
    c = bg16()
    arrow = poly([(7.5, 2), (12, 7), (9, 7), (9, 13), (6, 13), (6, 7), (3, 7)])
    c.shade(arrow, RAMP['lim'], hl=1, sh=1, mid=2)
    return c


@it
def in_debuff():
    c = bg16()
    arrow = poly([(7.5, 13), (12, 8), (9, 8), (9, 2), (6, 2), (6, 8), (3, 8)])
    c.shade(arrow, RAMP['vio'], hl=1, sh=1, lo=1, mid=2, hi=3)
    return c


@it
def in_vibe():
    c = bg16()
    # 최면 소용돌이: 두 팔 나선(마젠타/연보라) — 눈이 아니라 "어지럽히는 무늬"
    for arm, col in ((0.0, 9), (math.pi, 20)):
        t = 0.0
        while t < 4.6 * math.pi:
            r = 0.55 + 0.52 * t
            if r > 6.4:
                break
            x = 7.5 + r * math.cos(t + arm)
            y = 7.5 + r * math.sin(t + arm)
            c.dot(int(round(x - 0.5)), int(round(y - 0.5)), col)
            t += 0.12
    c.dots([(7, 7, 31), (8, 7, 31), (7, 8, 31), (8, 8, 31)])
    return c


@it
def in_luck_down():
    c = bg16()
    clover(c, 5.0, 5.0, 2.1, RAMP['lim'])
    c.fill(poly([(8.5, 9.5), (13.5, 9.5), (11, 13.5)]), 20)
    c.fill(rect(10, 7, 12, 9), 20)
    return c


@it
def in_jinx():
    return int_from_status('jinx')


@it
def in_hex():
    return int_from_status('hex')


@it
def in_glitch():
    return int_from_status('glitch')


@it
def in_tilt():
    return int_from_status('ember')


@it
def in_heat():
    """달아오름(DIFF1): 주황 불꽃(뾰족한 혀 둘) + 오른쪽 위로 오르는 노랑 화살표 — 불씨(숯덩이·틈빛)·hype(큰 둥근 불꽃)와 다르게 '위로 오름'이 보이게."""
    c = bg16()
    flame = poly([(5.5, 1.5), (7, 4), (9, 6.5), (9.5, 9.5), (8, 12.5), (5.5, 13.5), (3, 12.5), (1.8, 9.5), (2.5, 7), (4, 5.5), (4.2, 3.5)])
    c.shade(flame, RAMP['org'], hl=1, sh=1, mid=2)
    c.fill(poly([(5.5, 7), (7.5, 9.5), (6.8, 12), (5.5, 12.5), (4, 12), (3.5, 9.5)]), 27)
    c.fill(rect(5, 10, 6, 11), 28)
    arrow = poly([(12.5, 1.5), (14.5, 4.5), (13.3, 4.5), (13.3, 8), (11.7, 8), (11.7, 4.5), (10.5, 4.5)])
    c.fill(arrow, 27)
    return c


@it
def in_summon():
    c = bg16()
    body = ell(6.0, 9.5, 4.4, 3.8)
    c.shade(body, RAMP['lim'], hl=1, sh=1, lo=1, mid=2, hi=3)
    c.dots([(4, 8, 31), (7, 8, 31), (4, 9, 6), (7, 9, 6)])
    plus = rect(11, 2, 12, 7) | rect(9, 4, 14, 5)
    c.shade(plus, [26, 27, 28, 28], hl=1, sh=1)
    return c


@it
def in_unknown():
    c = bg16()
    q = glyph(["..####..", ".##..##.", ".....##.", "....##..", "...##...", "........", "...##..."], 4, 3)
    c.fill(shift(q, 1, 1) & ~q, 22)
    c.fill(q, 27)
    c.fill(q & rect(0, 0, 15, 4), 28)
    return c


@it
def in_stun():
    c = bg16()
    face = disc(7.5, 9.5, 4.8)
    c.shade(face, RAMP['yel'], hl=1, sh=1, lo=0, mid=2, hi=3)
    for ex in (5, 9):  # X 눈
        c.dots([(ex, 8, 6), (ex + 2, 8, 6), (ex + 1, 9, 6), (ex, 10, 6), (ex + 2, 10, 6)])
    c.fill(rect(6, 12, 9, 12), 6)
    for x, y in ((3, 3), (8, 2), (13, 3)):
        c.dots([(x, y - 1, 31), (x - 1, y, 31), (x + 1, y, 31), (x, y + 1, 31), (x, y, 27)])
    return c


@it
def in_special():
    c = bg16()
    d = poly([(7.5, 1.5), (13, 7.5), (7.5, 13.5), (2, 7.5)])
    c.shade(d, RAMP['mag'], hl=2, sh=2, mid=2, hi=3)
    c.fill(glyph(["##", "##", "##", "..", "##"], 7, 4), 0)
    return c


# ====================================================================== 노드 16×16
NODE = {}


def nd(f):
    NODE[f.__name__[3:]] = f
    return f


def nbg():
    c = Canvas(16)
    c.fill(disc(7.5, 7.5, 7), 3)
    return c


@nd
def nd_battle():
    c = nbg()
    c.shade(disc(7.5, 7.5, 5), RAMP['org'], hl=1, sh=1, lo=1, mid=2, hi=3)
    c.fill(ring(7.5, 7.5, 3.4, 2.4), 27)
    c.fill(disc(7.5, 7.5, 1.4), 27)
    return c


@nd
def nd_elite():
    c = nbg()
    crown = poly([(3.5, 6), (3.5, 2), (5.5, 4), (7.5, 1.5), (9.5, 4), (11.5, 2), (11.5, 6)])
    c.shade(crown, RAMP['yel'], hl=1, sh=0, lo=1, mid=2, hi=3)
    c.shade(disc(7.5, 10, 3.6), RAMP['org'], hl=1, sh=1, lo=1, mid=2, hi=3)
    c.fill(disc(7.5, 10, 1.2), 27)
    return c


@nd
def nd_event():
    c = nbg()
    cap = ell(7.5, 6, 5.5, 4) & rect(0, 0, 15, 7)
    c.shade(cap, RAMP['mag'], hl=1, sh=1)
    c.fill(rect(2, 7, 13, 7), 7)
    c.shade(rect(6, 8, 9, 12), RAMP['mau'], hl=1, sh=1)
    c.fill(glyph(["##.", "..#", ".#.", "...", ".#."], 6, 3), 31)
    return c


@nd
def nd_shop():
    c = nbg()
    for y, rp in ((10, 'cyn'), (7, 'mag'), (4, 'yel')):
        c.shade(rrect(3, y, 12, y + 2, 1), RAMP[rp], hl=0, sh=1, lo=0, mid=2, hi=3)
    c.dots([(5, 5, 28), (8, 8, 10), (5, 11, 14)])
    return c


@nd
def nd_rest():
    c = nbg()
    c.shade(ell(7.5, 9, 3.4, 2.6), RAMP['mag'], hl=1, sh=1, lo=1, mid=2, hi=3)
    c.fill(poly([(1.5, 6), (4.5, 8.5), (4.5, 9.5), (1.5, 12)]), 13)
    c.fill(poly([(13.5, 6), (10.5, 8.5), (10.5, 9.5), (13.5, 12)]), 13)
    c.fill(star(7.5, 3.5, 2.6, 1, 4), 27)
    return c


@nd
def nd_boss():
    c = nbg()
    eye = poly([(1.5, 8), (4, 4), (7.5, 3), (11, 4), (13.5, 8), (11, 12), (7.5, 13), (4, 12)])
    c.fill(eye, 31)
    c.fill(disc(7.5, 8, 3.6), 9)
    c.fill(disc(7.5, 8, 1.8), 6)
    c.dot(6, 6, 31)
    c.fill(poly([(3, 3), (3, 0), (6, 3)]), 24)
    c.fill(poly([(12, 3), (12, 0), (9, 3)]), 24)
    return c


@nd
def nd_start():
    c = nbg()
    c.shade(disc(7.5, 6, 3) & rect(0, 0, 15, 6), RAMP['cyn'], hl=1, sh=0, lo=1, mid=2, hi=3)
    c.shade(ell(7.5, 8, 6, 2.5), RAMP['mau'], hl=1, sh=1)
    c.dots([(4, 8, 27), (7, 9, 9), (11, 8, 27)])
    c.fill(rect(6, 11, 9, 11), 27)
    c.fill(rect(7, 12, 8, 12), 28)
    return c


NODE_STATES = ['', 'visited', 'current', 'locked']


def gray_of(i):
    r, g, b = PAL[i]
    return 0.299 * r + 0.587 * g + 0.114 * b


def node_variant(c, state):
    a = c.a.copy()
    if state == 'visited':
        for y in range(16):
            for x in range(16):
                v = a[y, x]
                if v >= 0 and v not in (3, 6):
                    g = gray_of(v)
                    a[y, x] = 31 if g > 190 else 30 if g > 110 else 29
        cc = Canvas(16)
        cc.a = a
        # 방문 표시: 라임 체크
        cc.fill(pts((10, 12), (11, 13), (12, 12), (13, 11), (14, 10)), 17)
        return cc.finish()
    if state == 'locked':
        for y in range(16):
            for x in range(16):
                v = a[y, x]
                if v >= 0 and v != 6:
                    a[y, x] = 1 if v == 3 else (29 if gray_of(v) < 150 else 30)
        cc = Canvas(16)
        cc.a = a
        return cc.finish()
    if state == 'current':
        cc = Canvas(16, outline=27)
        cc.a = a
        im = cc.finish()
        return im
    return c.finish()


# ====================================================================== 출력
def build_all():
    out = {}
    for k, f in ST.items():
        out['icon_status_' + k] = ('status', f().finish())
    for k, f in INT.items():
        out['icon_intent_' + k] = ('intent', f().finish())
    for k, f in NODE.items():
        c = f()
        for s in NODE_STATES:
            name = 'icon_node_' + k + ('_' + s if s else '')
            out[name] = ('node', node_variant(c, s))
    for k, f in RES.items():
        out['icon_res_' + k] = ('res', f().finish())
    return out


ST_ORDER = ['strength', 'dexterity', 'weak', 'vulnerable', 'frail', 'melt', 'spikes', 'regen', 'stun', 'marked',
            'blessed', 'jinx', 'glitch', 'hex', 'dazed', 'tilt', 'ember', 'chill', 'hype', 'vision']
INT_ORDER = ['attack', 'attack_heavy', 'defend', 'buff', 'debuff', 'vibe', 'luck_down', 'jinx', 'hex', 'glitch',
             'tilt', 'heat', 'summon', 'unknown', 'stun', 'special']
NODE_ORDER = ['start', 'battle', 'elite', 'event', 'shop', 'rest', 'boss']
RES_ORDER = ['chip', 'shard', 'mojo', 'luck', 'trip', 'call', 'pouch', 'discard', 'exhaust']

if __name__ == '__main__':
    allic = build_all()
    ims, labels = [], []
    for k in ST_ORDER:
        ims.append(allic['icon_status_' + k][1]); labels.append(k)
    pxlib.contact_sheet(ims, labels, scale=10, cols=10).save('/tmp/status.png')
    ims = [allic['icon_intent_' + k][1] for k in INT_ORDER]
    pxlib.contact_sheet(ims, INT_ORDER, scale=8, cols=8).save('/tmp/intent.png')
    ims, labels = [], []
    for k in NODE_ORDER:
        for s in NODE_STATES:
            ims.append(allic['icon_node_' + k + ('_' + s if s else '')][1]); labels.append(k + ' ' + s)
    pxlib.contact_sheet(ims, labels, scale=6, cols=8).save('/tmp/node.png')
    ims = [allic['icon_res_' + k][1] for k in RES_ORDER]
    pxlib.contact_sheet(ims, RES_ORDER, scale=10, cols=8).save('/tmp/res.png')
    print(len(allic))
