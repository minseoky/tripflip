"""이벤트 장면 7종 + 적 2종(64x64) 코드 드로잉. `python3 tools/sprites/scenes_c.py` 로 전부 저장·시트 생성."""
import os, sys, math
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import draw
from draw import (Canvas, disc, ell, rect, poly, line, star, arc, RAMP, INK, PLUM, shift, pts, rrect)
import pxlib
from PIL import Image

ROOT = pxlib.ROOT
N = 64
VIO, MAG, CYN, LIM, ORG, YEL, MAU = (RAMP[k] for k in ('vio', 'mag', 'cyn', 'lim', 'org', 'yel', 'mau'))
CREAM = [30, 28, 28, 31]


def dil(m):
    p = np.pad(m, 1)
    return (p[:-2, 1:-1] | p[2:, 1:-1] | p[1:-1, :-2] | p[1:-1, 2:]) & ~m


def O(c, m, ramp, spec=None, hl=1, sh=1, ol=INK):
    """외곽선 + 3단 셰이딩 오브젝트."""
    c.a[dil(m)] = ol
    c.shade(m, ramp, hl, sh, spec)
    return m


def tent(ps, r0, r1):
    m = np.zeros((N, N), bool)
    for (x0, y0), (x1, y1) in zip(ps, ps[1:]):
        k = max(abs(x1 - x0), abs(y1 - y0), 1)
        for i in range(int(k) + 1):
            t = i / k
            m |= disc(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, r0 + (r1 - r0) * t)
    return m


def dither(c, m, col, ph=0):
    yy, xx = np.mgrid[0:N, 0:N]
    c.a[m & (((xx + yy) % 2) == ph)] = col


def bricks(c, y0, y1, x0=0, x1=63, base=2, joint=1, hi=3, bh=5, bw=10):
    c.fill(rect(x0, y0, x1, y1), base)
    for r, y in enumerate(range(y0, y1 + 1, bh)):
        c.hline(x0, x1, y, joint)
        off = (r % 2) * (bw // 2)
        for x in range(x0 - off, x1 + 1, bw):
            c.vline(x, y, min(y + bh - 1, y1), joint) if x >= x0 else None
            c.dot(x + 1, y + 1, hi)
            c.dot(x + 2, y + 1, hi)


def coin(c, cx, cy, r=3, ramp=VIO, mark=1):
    m = disc(cx, cy, r + 0.4)
    O(c, m, ramp, spec=(int(cx - r // 2), int(cy - r // 2)) if r > 2 else None)
    if mark and r >= 3:
        c.dot(int(cx), int(cy), 6)
        c.dot(int(cx) + 1, int(cy) + 1, 9) if r >= 4 else None
    return m


def eye(c, cx, cy, r=3, pup=6, look=(0, 0), col=31, iris=None):
    O(c, disc(cx, cy, r), [30, col, col, col], hl=0, sh=1)
    px, py = cx + look[0], cy + look[1]
    if iris is not None:
        c.fill(disc(px, py, max(1, r - 1)), iris)
        c.fill(disc(px, py, max(1, r - 2)) if r > 2 else pts((int(px), int(py))), pup)
    else:
        c.fill(disc(px, py, (r - 1.5) if r > 3 else 1), pup)
    c.dot(int(px - 1), int(py - 1), 31)


def glow(c, cx, cy, r, col, col2=None):
    d = disc(cx, cy, r) & (c.a >= 0)
    yy, xx = np.mgrid[0:N, 0:N]
    c.a[d & (xx % 2 == 0) & (yy % 2 == 0)] = col
    if col2 is not None:
        c.a[disc(cx, cy, r * 0.55) & (c.a >= 0)] = col2


def sparks(c, lst, col=21):
    for x, y in lst:
        c.dot(x, y, col)


def plus(c, x, y, col=31):
    c.dot(x, y, col); c.dot(x - 1, y, col); c.dot(x + 1, y, col); c.dot(x, y - 1, col); c.dot(x, y + 1, col)


# ------------------------------------------------------------------ 장면
def octo_head(c, cx, cy, rx, ry, ramp=MAG, eyes=True, look=(0, 0), lid=False):
    m = ell(cx, cy, rx, ry)
    O(c, m, ramp, hl=2, sh=2)
    # 얼룩
    for dx, dy in ((-rx * .3, -ry * .55), (rx * .25, -ry * .6), (rx * .5, -ry * .25)):
        c.dot(int(cx + dx), int(cy + dy), ramp[2])
    return m


def scene_backalley_dealer():
    c = Canvas(N)
    # 골목 양쪽 벽 + 끝 + 바닥
    c.fill(rect(0, 0, 63, 63), 1)
    bricks(c, 0, 40, 0, 63, base=2, joint=1, hi=3)
    # 골목 끝 어두운 틈(중앙 상단)
    c.fill(rect(22, 0, 42, 36), 0)
    c.fill(rect(24, 6, 40, 36), 1)
    dither(c, rect(24, 6, 40, 36), 2, 0)
    # 끝의 보라 안개 빛
    c.fill(ell(32, 36, 14, 8), 4)
    dither(c, ell(32, 34, 11, 11) & (c.a == 1), 4, 1)
    # 바닥: 젖은 타일
    c.fill(rect(0, 41, 63, 63), 1)
    for y in range(41, 64, 4):
        c.hline(0, 63, y, 2)
    c.hline(0, 63, 41, 4)
    # 네온 간판(좌): 시안 화살표 + 'OPEN' 기호
    O(c, rect(3, 6, 17, 16), [1, 1, 2, 3])
    c.fill(rect(5, 8, 15, 14), 1)
    c.hline(5, 15, 8, 13); c.hline(5, 15, 14, 13); c.vline(5, 8, 14, 13); c.vline(15, 8, 14, 13)
    c.hline(8, 12, 11, 14); c.dot(12, 10, 14); c.dot(12, 12, 14)
    glow(c, 10, 11, 9, 3)
    # 전등(우): 마젠타 램프 + 빛무리
    c.vline(52, 0, 7, 6)
    O(c, poly([(48, 14), (56, 14), (54, 8), (50, 8)]), MAG, spec=(51, 9))
    c.fill(rect(50, 14, 54, 15), 10)
    glow(c, 52, 17, 14, 7, None)
    glow(c, 52, 20, 7, 8, None)
    # 쓰레기통(좌 하)
    O(c, rect(2, 33, 10, 44), [0, 1, 5, 29], spec=(3, 34))
    c.hline(2, 10, 37, 5); c.hline(3, 9, 40, 5)
    O(c, rect(1, 31, 11, 33), [0, 5, 29, 29])
    # 상자(우)
    O(c, rect(52, 33, 62, 44), [22, 5, 7, 8], hl=1)
    c.hline(52, 62, 38, 6); c.vline(57, 33, 44, 6)
    # 접이식 탁자: 다리(X) + 상판
    c.stroke((16, 60), (30, 44), 6, 2); c.stroke((46, 60), (34, 44), 6, 2)
    c.stroke((16, 44), (30, 60), 29); c.stroke((46, 44), (34, 60), 29)
    # 문어(탁자 뒤)
    body = octo_head(c, 32, 22, 10, 10)
    # 후드/모자 — 작은 중절모
    O(c, rect(26, 6, 38, 12), VIO, spec=(27, 7))
    c.hline(26, 38, 11, 9); c.hline(26, 38, 10, 8)
    O(c, rect(21, 13, 43, 14), [6, 4, 19, 20])
    # 눈(처진 게슴츠레) + 입
    eye(c, 28, 22, 4, 6, look=(1, 1))
    eye(c, 37, 22, 4, 6, look=(1, 1))
    c.hline(24, 32, 18, 7); c.hline(33, 41, 18, 7)  # 눈꺼풀
    c.dots([(30, 28), (31, 29), (32, 29), (33, 29), (34, 28)], 6)
    # 문어 어깨 — 탁자 뒤로 내려오는 촉수들(뒷줄)
    for ps in ([(24, 27), (22, 34), (24, 40)], [(40, 27), (42, 34), (40, 40)]):
        O(c, tent(ps, 3, 2), MAG, hl=1)
    # 상판
    top = rect(8, 41, 56, 46)
    O(c, top, MAU, hl=1)
    c.hline(9, 55, 46, 29)
    c.hline(8, 56, 41, 31)
    c.fill(rect(9, 47, 55, 52), 7)  # 테이블보 자락
    c.hline(9, 55, 47, 8)
    for x in range(11, 56, 4):
        c.vline(x, 49, 52, 5)
    c.hline(9, 55, 52, 6)
    # 보라 저주 코인 더미(우)
    for i, (x, y) in enumerate(((46, 39), (53, 39), (49, 34))):
        coin(c, x, y, 3.5)
        c.fill(disc(x, y, 1.5), 20); c.dot(x, y, 6)
    sparks(c, [(44, 31), (53, 32), (55, 37)])
    plus(c, 50, 29, 21)
    # 닦는 팔: 좌측 촉수가 코인을 들고 천으로 닦음
    arm = tent([(22, 30), (17, 36), (18, 41), (24, 43)], 2.4, 1.6)
    O(c, arm, MAG)
    big = coin(c, 21, 36, 5)
    c.fill(disc(21, 36, 2), 20)
    c.dot(21, 36, 6); c.dot(20, 35, 21)
    # 천(흰 헝겊)
    O(c, poly([(24, 36), (29, 34), (30, 40), (25, 42)]), [30, 31, 31, 31], spec=(26, 36))
    c.stroke((26, 37), (28, 39), 30)
    # 반짝임(닦는 효과)
    plus(c, 16, 31, 31)
    c.dot(14, 29, 21); c.dot(18, 33, 14)
    # 앞쪽 촉수: 탁자 앞으로 늘어짐
    for ps in ([(30, 38), (34, 43), (33, 50), (38, 55)], [(36, 40), (40, 46), (44, 52), (42, 57)]):
        O(c, tent(ps, 2.2, 1.2), MAG)
    # 빨판 점
    for x, y in ((34, 46), (36, 52), (41, 49), (43, 54)):
        c.dot(x, y, 10)
    # 바닥 반사(보라 줄)
    c.hline(4, 14, 58, 19); c.hline(40, 60, 61, 4)
    return c.finish(outline=False)


def scene_overdue_notice():
    c = Canvas(N)
    bricks(c, 0, 52, 0, 63, base=2, joint=1, hi=3, bh=6, bw=12)
    c.fill(rect(0, 53, 63, 63), 1)
    c.hline(0, 63, 53, 4)
    for x in range(0, 64, 8):
        c.dot(x + 3, 58, 2)
    # 문(좌 뒤): 어두운 문틀 + 사이렌 램프
    O(c, rect(2, 6, 14, 52), [1, 0, 1, 2])
    c.fill(rect(4, 9, 12, 52), 0)
    c.dot(10, 30, 26)
    O(c, rect(46, 3, 52, 7), ORG, spec=(47, 4))
    glow(c, 49, 8, 10, 22)
    c.hline(2, 62, 0, 6)
    # 네온 사인(우 뒤): 느낌표
    c.fill(rect(55, 8, 57, 15), 9); c.fill(rect(55, 18, 57, 19), 9)
    glow(c, 56, 13, 8, 7)
    # 영수증 몸통
    rec = poly([(9, 8), (33, 8), (33, 49), (30, 52), (27, 49), (24, 52), (21, 49), (18, 52), (15, 49), (12, 52), (9, 49)])
    rec = rec | rect(9, 8, 33, 48)
    O(c, rec, CREAM, hl=1, sh=1)
    c.fill(rect(10, 9, 10, 47), 31)
    c.vline(33, 9, 48, 30)
    # 영수증 위쪽 말림
    c.hline(10, 32, 9, 31)
    # 얼굴
    eye(c, 16, 17, 4, 6, look=(1, 1))
    eye(c, 27, 17, 4, 6, look=(-1, 1))
    c.hline(12, 20, 12, 6); c.dot(21, 13, 6); c.hline(23, 31, 13, 6)  # 찌푸린 눈썹
    c.dot(20, 12, 6); c.dot(22, 13, 6)
    c.dots([(14, 25), (15, 24), (16, 25), (17, 24), (18, 25), (19, 24), (20, 25), (21, 24), (22, 25), (23, 24), (24, 25), (25, 24), (26, 25), (27, 24)], 6)
    c.hline(16, 25, 26, 6)
    c.dot(17, 25, 31); c.dot(20, 25, 31); c.dot(23, 25, 31)
    # 글줄(인쇄)
    for y, w in ((31, 18), (34, 14), (37, 18), (40, 10)):
        c.hline(12, 12 + w, y, 29)
        for x in range(13, 12 + w, 4):
            c.dot(x, y, 30)
    c.hline(12, 30, 43, 6)
    c.fill(rect(24, 45, 30, 46), 8)
    # 다리
    for x in (16, 26):
        O(c, rect(x, 52, x + 1, 58), [5, 5, 29, 29])
        O(c, rect(x - 2, 58, x + 3, 60), MAG, spec=(x - 2, 58))
    # 팔: 오른쪽으로 쭉 뻗어 봉투를 내민다
    c.stroke((33, 28), (37, 31), 6, 3)
    c.stroke((33, 28), (37, 31), 29, 1)
    c.stroke((37, 31), (41, 33), 6, 2)
    c.stroke((37, 31), (41, 33), 29, 1)
    # 빨간 봉투
    env = rect(40, 26, 61, 45)
    O(c, env, [22, 22, 23, 24], hl=1, sh=1)
    c.fill(rect(41, 27, 60, 44), 23)
    c.hline(41, 60, 27, 24); c.vline(41, 27, 44, 24)
    c.hline(41, 60, 44, 22); c.vline(60, 28, 44, 22)
    # 덮개 V
    c.stroke((41, 27), (50, 36), 22); c.stroke((60, 27), (51, 36), 22)
    c.stroke((41, 28), (50, 37), 24)
    # 밀랍 도장
    O(c, disc(50, 38, 3), MAG, spec=(49, 37))
    c.dot(50, 38, 6)
    # 손(영수증 쪽 손가락)
    O(c, disc(40, 34, 2), CREAM)
    # 느낌표 스탬프
    c.fill(rect(55, 31, 56, 36), 10); c.fill(rect(55, 38, 56, 39), 10)
    c.fill(rect(43, 40, 47, 40), 25)
    # 떨어지는 종이/분노
    sparks(c, [(37, 22), (44, 21)], 24)
    plus(c, 38, 19, 28)
    return c.finish(outline=False)


def scene_curse_shrine():
    c = Canvas(N)
    c.fill(rect(0, 0, 63, 63), 1)
    # 하늘 그라데이션 안개
    c.fill(rect(0, 20, 63, 50), 2)
    dither(c, rect(0, 14, 63, 22), 2, 0)
    c.fill(ell(32, 40, 28, 14), 3)
    dither(c, ell(32, 38, 22, 10), 4, 1)
    # 별
    for x, y in ((6, 25), (57, 22), (47, 28), (13, 33), (22, 26), (52, 40)):
        c.dot(x, y, 20 if (x + y) % 2 else 21)
    # 기둥
    for x in (1, 58):
        O(c, rect(x, 0, x + 4, 62), [6, 5, 7, 8], hl=1)
        c.vline(x + 1, 0, 62, 8)
    # 바닥: 돌바닥
    c.fill(rect(5, 54, 58, 63), 1)
    c.hline(5, 58, 54, 4)
    for y in (58, 62):
        c.hline(5, 58, y, 2)
    for x in (12, 26, 40, 50):
        c.vline(x, 55, 58, 2); c.vline(x + 6, 59, 62, 2)
    # 석등(좌)
    O(c, rect(9, 46, 12, 54), MAU, spec=(9, 47))
    O(c, rect(7, 40, 14, 46), MAU, spec=(7, 41))
    c.fill(rect(9, 42, 12, 44), 9)
    glow(c, 10, 43, 7, 7)
    O(c, poly([(6, 40), (15, 40), (10, 36)]), VIO, spec=(8, 39))
    # 기와지붕(처마)
    roof = poly([(0, 0), (63, 0), (63, 9), (58, 15), (53, 17), (11, 17), (6, 15), (0, 9)])
    roof = roof | rect(0, 0, 63, 12)
    O(c, roof, VIO, hl=1, sh=2)
    # 기와 줄무늬
    for x in range(1, 63, 5):
        c.vline(x, 0, 12, 4)
        c.vline(x + 1, 0, 12, 20)
    c.hline(0, 63, 8, 20)
    # 처마 끝 와당(둥근 마감)
    for x in range(3, 62, 5):
        c.fill(disc(x + 1, 14, 2), 7)
        c.dot(x, 13, 9)
        c.dot(x + 1, 14, 6)
    c.hline(10, 54, 17, 6)
    # 서까래/보
    c.fill(rect(8, 18, 55, 20), 5)
    c.hline(8, 55, 18, 7); c.hline(8, 55, 20, 6)
    for x in range(10, 55, 6):
        c.vline(x, 18, 20, 6)
    # 풍경: 줄 + 코인 + 종이술
    def chime(x, y0, y1, r, big=False):
        c.vline(x, 21, y1 - r, 29)
        glow(c, x, y1, r + 5, 3) if not big else None
        coin(c, x, y1, r)
        c.fill(disc(x, y1, max(1, r - 2)), 20)
        c.fill(rect(x - 1, y1 - 1, x, y1), 6) if r > 3 else c.dot(x, y1, 6)
        c.dot(x - r // 2, y1 - r // 2, 21)
    chime(32, 21, 37, 9)
    glow(c, 32, 37, 15, 4)
    coin(c, 32, 37, 9)
    c.fill(disc(32, 37, 6), 20)
    c.fill(disc(32, 37, 3), 19)
    c.fill(rect(31, 36, 32, 37), 6)  # 중앙 사각 구멍
    c.arc = None
    c.dot(28, 31, 21); c.dot(29, 30, 21); c.dot(27, 32, 21)
    chime(15, 21, 32, 4)
    chime(49, 21, 34, 4)
    # 흔들림 표시(점선 궤적)
    for x, y in ((38, 46), (41, 45), (44, 43)):
        c.dot(x, y, 21)
    for x, y in ((26, 46), (23, 45), (20, 43)):
        c.dot(x, y, 20)
    # 종이술(시데) 아래: 지그재그 흰 종이
    c.vline(32, 46, 49, 29)
    O(c, poly([(29, 49), (35, 49), (34, 52), (35, 54), (33, 56), (34, 58), (30, 58), (31, 56), (29, 54), (30, 52)]), CREAM, spec=(30, 50))
    c.dots([(31, 52), (32, 54), (31, 56)], 8)
    # 작은 풍경 아래 술
    c.vline(15, 37, 42, 8); c.vline(49, 39, 44, 8)
    c.dot(15, 43, 9); c.dot(49, 45, 9)
    # 떠도는 보라 불꽃
    plus(c, 22, 30, 20)
    plus(c, 44, 24, 21)
    sparks(c, [(54, 33), (6, 29)], 21)
    return c.finish(outline=False)


def scene_ominous_gift():
    c = Canvas(N)
    c.fill(rect(0, 0, 63, 63), 1)
    # 바닥/벽 경계
    c.fill(rect(0, 44, 63, 63), 1)
    c.fill(rect(0, 0, 63, 43), 1)
    dither(c, rect(0, 30, 63, 43), 2, 0)
    c.hline(0, 63, 44, 3)
    for y in (50, 57):
        c.hline(0, 63, y, 2)
    # 새어 나오는 빛 원뿔
    cone = poly([(25, 30), (39, 30), (60, 0), (4, 0)])
    dither(c, cone, 3, 0)
    cone2 = poly([(27, 30), (37, 30), (50, 0), (14, 0)])
    dither(c, cone2, 4, 1)
    c.a[poly([(29, 30), (35, 30), (40, 8), (24, 8)])] = 4
    # 상자 윗면(원근) + 앞면
    front = rect(14, 35, 50, 58)
    O(c, poly([(14, 35), (50, 35), (46, 26), (18, 26)]), MAU, spec=(19, 27))
    # 뚜껑 틈: 약간 열림
    O(c, rect(12, 33, 52, 38), [29, 5, 7, 8], hl=1)
    O(c, rect(14, 38, 50, 58), [5, 29, 30, 31] if False else MAU, hl=2, sh=2)
    c.fill(rect(16, 40, 48, 56), 29)
    c.fill(rect(15, 39, 15, 57), 30)
    c.hline(15, 49, 39, 30)
    c.hline(15, 49, 57, 5)
    c.vline(49, 39, 57, 5)
    # 뚜껑 윗면(보이도록 위로 뜬 느낌)
    c.fill(rect(13, 34, 51, 36), 7)
    c.hline(13, 51, 34, 9)
    # 틈새 빛(뚜껑과 몸통 사이)
    c.hline(15, 49, 37, 10)
    c.hline(17, 47, 37, 31)
    c.hline(15, 49, 38, 20)
    c.fill(rect(20, 36, 44, 36), 21)
    # 새는 빛줄기(위로)
    for x in (20, 25, 32, 39, 44):
        c.vline(x, 30 - (x % 5), 35, 21)
    c.vline(32, 24, 35, 31)
    # 세로 리본
    c.fill(rect(29, 39, 35, 57), 8)
    c.vline(29, 39, 57, 9); c.vline(35, 39, 57, 7)
    c.fill(rect(29, 33, 35, 36), 8)
    c.vline(29, 33, 36, 9)
    c.hline(29, 35, 37, 10)
    # 가로 리본
    c.fill(rect(15, 47, 49, 50), 8)
    c.hline(15, 49, 47, 9); c.hline(15, 49, 50, 7)
    # 매듭 리본 (뚜껑 위)
    O(c, poly([(32, 30), (22, 22), (18, 27), (24, 32)]), MAG, spec=(22, 24))
    O(c, poly([(32, 30), (42, 22), (46, 27), (40, 32)]), MAG, spec=(42, 24))
    O(c, rect(30, 28, 34, 33), MAG, spec=(30, 28))
    c.fill(rect(31, 29, 33, 31), 9)
    # 리본 꼬리
    O(c, poly([(30, 33), (26, 40), (28, 41), (31, 35)]), MAG)
    # 쪽지(우 앞)
    c.stroke((46, 41), (50, 46), 29)
    O(c, poly([(46, 44), (58, 42), (60, 56), (48, 58)]), CREAM, spec=(47, 45))
    c.hline(50, 57, 47, 29); c.hline(50, 57, 50, 29)
    c.dots([(51, 53), (53, 52), (55, 53)], 29)
    # 쪽지 위 눈 모양 도장
    c.fill(rect(52, 44, 56, 45), 8)
    c.dot(54, 44, 6)
    # 바닥 보라 빛 웅덩이
    c.fill(ell(32, 60, 26, 3), 3)
    dither(c, ell(32, 60, 20, 2), 19, 0)
    # 떠다니는 불꽃
    plus(c, 11, 18, 20); plus(c, 53, 14, 21)
    sparks(c, [(8, 26), (57, 24), (17, 12), (47, 9)], 21)
    return c.finish(outline=False)


def scene_curse_market():
    c = Canvas(N)
    c.fill(rect(0, 0, 63, 63), 1)
    # 배경: 먼 골목 등불
    c.fill(rect(0, 18, 63, 50), 2)
    dither(c, rect(0, 12, 63, 20), 2, 1)
    for x, y in ((7, 30), (56, 28), (30, 26)):
        O(c, rect(x, y, x + 2, y + 3), MAG, spec=(x, y))
        glow(c, x + 1, y + 2, 5, 3)
    # 천막(보라/마젠타 줄무늬)
    tent_m = poly([(4, 18), (60, 18), (63, 6), (1, 6)]) | rect(1, 6, 62, 18)
    tent_m = poly([(0, 20), (63, 20), (56, 3), (7, 3)])
    O(c, tent_m, VIO, hl=1, sh=1)
    for i, x in enumerate(range(-4, 66, 8)):
        pg = poly([(x, 20), (x + 4, 20), (x + 4 + (32 - x) * 0.0 + 0, 3), (x, 3)])
    # 줄무늬: 사다리꼴 안 세로 줄
    for x in range(4, 62, 10):
        sl = poly([(x - 1, 20), (x + 4, 20), (x + 3 + (x - 32) * -0.05, 3), (x - 1 + (x - 32) * -0.05, 3)]) & tent_m
        c.a[sl] = 8
        c.a[shift(sl, 0, 0) & (np.mgrid[0:N, 0:N][0] < 5)] = 7
    c.hline(8, 55, 3, 21)
    c.hline(2, 61, 4, 20)
    # 가장자리 스캘럽
    for x in range(1, 63, 6):
        sc = disc(x + 2, 21, 3) & rect(0, 21, 63, 26)
        O(c, sc | rect(x - 1, 20, x + 5, 21), MAG if (x // 6) % 2 else VIO)
    # 천막 기둥
    for x in (4, 58):
        O(c, rect(x, 24, x + 1, 56), [6, 5, 5, 7])
    # 천막 아래 어두운 안쪽
    c.fill(rect(7, 25, 57, 40), 1)
    dither(c, rect(7, 25, 57, 40), 2, 0)
    # 매달린 저주 코인 부적
    for x, y in ((14, 33), (32, 31), (50, 33)):
        c.vline(x, 25, y - 3, 29)
        coin(c, x, y, 3)
    # 판매대
    O(c, rect(3, 44, 60, 58), [6, 5, 7, 8], hl=1, sh=1)
    c.fill(rect(4, 45, 59, 57), 5)
    c.hline(4, 59, 45, 8)
    for x in range(8, 60, 8):
        c.vline(x, 47, 57, 6)
        c.dot(x + 3, 51, 7); c.dot(x + 4, 52, 7)
    O(c, rect(2, 42, 61, 45), MAU, spec=(3, 42))
    c.hline(3, 60, 45, 29)
    # 진열 코인(줄)
    for x in (30, 36, 42, 48, 54):
        coin(c, x, 39, 3)
    for x in (33, 39, 45, 51):
        coin(c, x, 34, 3) if False else None
    # 코인 탑
    for y in (40, 37, 34):
        O(c, ell(24, y, 4, 1.4), VIO, spec=None, hl=1, sh=1)
        c.hline(21, 27, y, 20)
    # 나침반(좌): 시안 링 + 이상한 바늘
    comp = disc(13, 38, 7)
    O(c, comp, [11, 12, 13, 14], hl=1, sh=1, spec=(9, 34))
    c.fill(disc(13, 38, 5), 1)
    c.fill(disc(13, 38, 4), 2)
    for dx, dy in ((0, -5), (0, 5), (-5, 0), (5, 0)):
        c.dot(13 + dx, 38 + dy, 14)
    # 바늘: 사선, 한쪽 마젠타/한쪽 흰색
    c.stroke((16, 34), (13, 38), 9)
    c.stroke((13, 38), (10, 42), 31)
    c.dot(13, 38, 14)
    c.dot(16, 33, 10)
    # 가격표
    O(c, rect(54, 44, 59, 48), CREAM, spec=(54, 44))
    c.hline(55, 58, 46, 8)
    plus(c, 22, 29, 21)
    sparks(c, [(44, 29), (10, 28), (57, 38)], 21)
    return c.finish(outline=False)


def scene_debt_octopus():
    c = Canvas(N)
    c.fill(rect(0, 0, 63, 63), 1)
    # 밤하늘
    dither(c, rect(0, 22, 63, 44), 2, 0)
    c.fill(rect(0, 30, 63, 50), 2)
    for x, y in ((4, 6), (14, 14), (22, 4), (36, 9), (8, 24), (48, 6), (58, 20), (30, 18)):
        c.dot(x, y, 20 if (x * y) % 2 else 21)
    for x, y in ((14, 14), (48, 6)):
        plus(c, x, y, 21)
    # 달
    glow(c, 50, 14, 16, 2)
    glow(c, 50, 14, 11, 3)
    O(c, disc(50, 14, 8), CREAM, spec=(46, 10))
    c.fill(disc(52, 16, 1), 30); c.dot(47, 17, 30); c.dot(52, 11, 30); c.dot(49, 19, 30)
    # 지붕 난간 / 바닥
    c.fill(rect(0, 48, 63, 63), 1)
    c.hline(0, 63, 48, 4)
    c.hline(0, 63, 49, 3)
    for x in range(0, 64, 8):
        c.vline(x, 50, 63, 2)
    # 먼 도시 실루엣
    for x, w, h in ((0, 7, 14), (8, 5, 9), (46, 6, 11), (54, 10, 16)):
        c.fill(rect(x, 48 - h, x + w, 47), 1)
        c.fill(rect(x, 48 - h, x + w, 48 - h), 3)
    c.dots([(2, 38), (4, 36), (57, 34), (60, 30), (48, 41)], 27)
    # 큰 문어
    head = ell(24, 25, 14, 13)
    O(c, head, MAG, hl=2, sh=2)
    c.dots([(14, 18), (15, 18), (18, 14), (30, 14), (32, 15), (35, 22)], 10)
    c.dots([(10, 28), (35, 30), (13, 36), (33, 36)], 7)
    # 눈
    eye(c, 18, 27, 4, 6, look=(1, 1))
    eye(c, 30, 27, 4, 6, look=(-1, 1))
    c.hline(13, 22, 23, 7); c.hline(26, 35, 23, 7)  # 무거운 눈꺼풀
    c.hline(14, 21, 24, 8); c.hline(27, 34, 24, 8)
    # 외눈 안경
    c.fill(ring_m(30, 27, 6, 5), 27)
    c.stroke((36, 29), (39, 36), 26)
    # 입 + 콧수염 느낌
    c.dots([(21, 35), (22, 36), (23, 36), (24, 36), (25, 36), (26, 35)], 6)
    # 촉수들
    arms = [
        ([(14, 34), (9, 42), (10, 50), (16, 55)], MAG),
        ([(20, 37), (20, 46), (26, 53), (33, 54)], MAG),
        ([(30, 36), (34, 43), (40, 47)], MAG),
    ]
    for ps, rp in arms:
        O(c, tent(ps, 3, 1.5), rp, hl=1)
    # 장부(오른 위로 든다)
    O(c, rect(36, 36, 52, 52), [22, 22, 23, 24], hl=1)
    c.fill(rect(37, 37, 51, 51), 23)
    c.vline(44, 37, 51, 22)
    c.hline(37, 51, 37, 24)
    c.fill(rect(38, 39, 43, 49), 28)
    c.fill(rect(45, 39, 50, 49), 28)
    for y in (41, 43, 45, 47):
        c.hline(39, 42, y, 29); c.hline(46, 49, y, 29)
    c.dot(47, 41, 8); c.dot(48, 41, 8)
    # 장부 든 촉수
    O(c, tent([(30, 36), (34, 41), (38, 46)], 2.4, 2), MAG)
    c.dots([(37, 46), (37, 48)], 10)
    # 펜 든 촉수(왼쪽 위)
    pen = tent([(7, 36), (6, 30), (8, 22)], 2.4, 1.6)
    O(c, pen, MAG)
    c.stroke((8, 21), (4, 10), 28, 2)
    c.stroke((8, 21), (4, 10), 31, 1)
    c.dot(3, 8, 13); c.dot(3, 9, 13)
    plus(c, 2, 5, 14)
    # 계약서 두루마리(바닥 앞)
    O(c, rect(10, 55, 62, 61), CREAM, spec=(10, 55))
    c.fill(rect(11, 56, 61, 60), 28)
    c.hline(11, 61, 60, 30)
    O(c, disc(9, 58, 3), CREAM, spec=(8, 56))
    c.dot(9, 58, 30)
    O(c, disc(62, 58, 3) & rect(0, 0, 63, 63), CREAM)
    for x in range(14, 40, 3):
        c.dot(x, 57, 29)
        c.dot(x + 1, 57, 30)
    c.stroke((42, 59), (50, 57), 5)
    c.dot(52, 58, 6)
    O(c, disc(56, 58, 2), MAG, spec=(55, 57))
    return c.finish(outline=False)


def ring_m(cx, cy, ro, ri):
    return disc(cx, cy, ro) & ~disc(cx, cy, ri)


def scene_hex_tattoo():
    c = Canvas(N)
    bricks(c, 0, 62, 0, 63, base=2, joint=1, hi=3, bh=6, bw=12)
    # 간판(위)
    O(c, rect(6, 3, 57, 19), [0, 1, 1, 2])
    c.fill(rect(7, 4, 56, 18), 0)
    c.hline(8, 55, 5, 9); c.hline(8, 55, 17, 9)
    c.vline(8, 5, 17, 9); c.vline(55, 5, 17, 9)
    glow(c, 32, 11, 26, 4) if False else None
    # 기호: 소용돌이눈, X, 무한, 삼각
    # 눈
    c.fill(ell(14, 11, 4, 3), 13); c.fill(disc(14, 11, 1), 0)
    c.fill(ell(14, 11, 2, 1), 0); c.dot(14, 11, 14)
    # X 두 겹
    c.stroke((24, 7), (30, 15), 10, 1); c.stroke((30, 7), (24, 15), 10, 1)
    # 무한(8자)
    c.fill(ring_m(35, 11, 3, 1), 14); c.fill(ring_m(41, 11, 3, 1), 14)
    # 삼각 + 점
    c.stroke((46, 15), (50, 7), 9); c.stroke((50, 7), (53, 15), 9); c.hline(46, 53, 15, 9)
    c.dot(50, 12, 10)
    for x in (10, 20, 33, 44):
        c.vline(x, 7, 9, 0) if False else None
    # 간판 연결 사슬
    c.vline(10, 0, 3, 29); c.vline(53, 0, 3, 29)
    # 플래시 시트(왼쪽 벽): 도안 3장
    for (x, y, col) in ((3, 24, 13), (3, 36, 9)):
        O(c, rect(x, y, x + 9, y + 9), CREAM, spec=(x, y))
        c.stroke((x + 2, y + 7), (x + 5, y + 2), col, 1)
        c.stroke((x + 5, y + 2), (x + 7, y + 7), col, 1)
        c.hline(x + 2, x + 7, y + 7, col)
    O(c, rect(53, 24, 60, 33), CREAM, spec=(53, 24))
    c.fill(star(56.5, 28.5, 3.5, 1.5, 6), 9)
    # 네온 OPEN 대신 우측 마젠타 빛
    glow(c, 56, 40, 10, 3)
    # 작업대/바닥
    c.fill(rect(0, 56, 63, 63), 5)
    c.hline(0, 63, 56, 7)
    c.hline(0, 63, 57, 8)
    c.hline(0, 63, 63, 6)
    # 팔(라임, 가로로 누움): 테이블 위
    arm = rrect(8, 47, 56, 55, 2)
    O(c, arm, LIM, hl=1, sh=1, spec=(10, 48))
    c.hline(10, 54, 54, 15)
    # 문신: 반쯤 그려진 보라 육각성
    hx = star(38, 51, 4, 2, 6, rot=-90)
    c.a[hx & arm] = 19
    c.hline(33, 43, 49, 20) if False else None
    c.dot(38, 51, 21)
    c.dot(34, 51, 20); c.dot(42, 51, 20); c.dot(35, 48, 20)  # 잉크 점
    # 문신 점선(아직 그리는 중)
    for x in (46, 48, 50, 52):
        c.dot(x, 50, 19)
    # 문신 기계: 코일 + 프레임 + 바늘
    O(c, rect(30, 22, 41, 29), CYN, spec=(30, 22))   # 코일 상단
    O(c, rect(27, 29, 40, 33), MAU, spec=(27, 29))
    O(c, rect(31, 33, 38, 41), MAU, spec=(31, 33))
    c.fill(rect(33, 22, 34, 29), 11); c.fill(rect(37, 22, 38, 29), 11)  # 코일 줄무늬
    c.hline(30, 41, 25, 14)
    # 와이어(위로)
    c.stroke((36, 22), (44, 12), 29, 1) if False else None
    c.stroke((41, 24), (46, 22), 29, 1); c.stroke((46, 22), (50, 24), 29, 1)
    # 튜브/바늘
    O(c, rect(33, 41, 36, 46), [29, 30, 31, 31], spec=(33, 41))
    c.vline(34, 46, 49, 31)
    c.dot(34, 50, 9)
    # 잉크 방울/스파크
    plus(c, 28, 44, 21)
    sparks(c, [(44, 44), (40, 45), (46, 41)], 20)
    c.dot(36, 49, 21)
    # 잉크병(우 앞)
    O(c, rect(56, 41, 61, 50), [6, 5, 7, 8], spec=(56, 41))
    c.fill(rect(57, 38, 60, 41), 31)
    c.fill(rect(58, 43, 59, 47), 20)
    return c.finish(outline=False)


# ------------------------------------------------------------------ 적
def alien_hex_slug():
    c = Canvas(N)
    # 점액 자국(바닥)
    O(c, ell(34, 59, 26, 1.5), [19, 20, 21, 21], hl=0, sh=0)
    # 몸통: 길고 끈끈한 민달팽이, 머리는 왼쪽 위로 치켜듦
    body = ell(36, 49, 24, 9) | ell(22, 41, 11, 12)
    body |= tent([(54, 52), (60, 55)], 4, 1.5)
    body &= ~rect(0, 58, 63, 63)
    O(c, body, CYN, hl=2, sh=2)
    # 배(밝은 아랫면)
    belly = ell(36, 56, 22, 3) & body
    c.a[belly] = 14
    c.a[belly & ~shift(belly, 0, -1)] = 13
    # 등 얼룩 (마젠타)
    for x, y, r in ((40, 44, 3), (48, 47, 2), (33, 47, 2), (53, 52, 1)):
        c.fill(disc(x, y, r) & body, 8)
        c.dot(x - 1, y - 1, 9)
    # 큰 눈
    eye(c, 14, 40, 5, 6, look=(1, 1), iris=9)
    eye(c, 26, 40, 5, 6, look=(-1, 1), iris=9)
    c.hline(10, 18, 35, 11)
    c.hline(22, 30, 35, 11)
    # 입
    c.dots([(17, 49), (18, 50), (19, 50), (20, 50), (21, 50), (22, 49)], 6)
    c.dot(19, 51, 31)
    # 더듬이 (작은)
    c.stroke((17, 31), (14, 26), 12, 1); c.stroke((24, 31), (28, 26), 12, 1)
    c.fill(disc(14, 25, 1), 13); c.fill(disc(28, 25, 1), 13)
    # 뾰족 모자(굽은 끝)
    hat = poly([(10, 33), (33, 33), (27, 22), (28, 14), (33, 8), (34, 12), (30, 16), (21, 20), (16, 26)])
    O(c, hat, VIO, hl=1, sh=1, spec=(14, 29))
    brim = ell(21, 33, 13, 3)
    O(c, brim, [4, 19, 20, 21])
    c.hline(13, 29, 32, 6)
    c.fill(rect(15, 28, 27, 30), 8)   # 모자 띠
    c.dot(21, 29, 28)
    # 별 장식
    c.dot(22, 25, 28); c.dot(22, 24, 28); c.dot(21, 25, 28); c.dot(23, 25, 28); c.dot(22, 26, 28)
    # 지팡이(오른쪽, 점액에 꽂힘) + 저주 코인
    c.stroke((48, 18), (50, 52), 6, 3)
    c.stroke((48, 18), (50, 52), 5, 1)
    O(c, rect(47, 12, 51, 19), [5, 5, 7, 8]) if False else None
    c.stroke((49, 16), (49, 22), 29, 1)
    coin(c, 49, 23, 6)
    c.fill(disc(49, 23, 3), 20)
    c.fill(rect(48, 22, 49, 23), 6)
    # 지팡이 보라 불꽃 반짝
    plus(c, 55, 17, 21); c.dot(43, 14, 20); c.dot(57, 28, 21)
    # 몸통 점액 광택
    for x, y in ((28, 43), (33, 41), (44, 41)):
        c.dot(x, y, 14)
    c.dots([(26, 55), (27, 56)], 11)
    # 점액 방울
    c.fill(disc(8, 56, 1), 21)
    c.dot(60, 58, 21)
    # 외곽선
    return c.finish()


def alien_jinx_peddler():
    c = Canvas(N)
    # 큰 짐 보따리(등, 오른쪽)
    pack = ell(43, 24, 15, 17) | rect(33, 24, 56, 38)
    pack = ell(43, 26, 15, 18) & rect(0, 0, 63, 45)
    O(c, pack, MAU, hl=2, sh=2)
    # 보따리 매듭 천 무늬
    c.fill(rect(30, 12, 56, 14), 5)
    c.hline(30, 56, 12, 7)
    for x in range(36, 56, 5):
        c.vline(x, 15, 40, 29)
    c.dots([(40, 20), (47, 23), (52, 30), (44, 33), (38, 29)], 31)
    # 보따리 위 물건: 두루마리, 병
    O(c, rect(35, 4, 52, 8), [7, 5, 8, 9] if False else MAG, spec=(35, 4))
    c.dots([(37, 6), (40, 6), (43, 6), (46, 6)], 7)
    O(c, rect(45, 1, 48, 5), CYN) if False else None
    O(c, disc(52, 10, 3), CYN, spec=(51, 9))
    # 어깨끈
    c.stroke((33, 15), (24, 36), 6, 2)
    c.stroke((33, 15), (24, 36), 5, 1)
    # 매달린 징크스 부적들
    def charm(x, y0, y1, kind):
        c.vline(x, y0, y1 - 2, 29)
        if kind == 0:
            coin(c, x, y1, 3)
        elif kind == 1:
            O(c, rect(x - 2, y1 - 3, x + 2, y1 + 3), CREAM, spec=(x - 2, y1 - 3))
            c.fill(rect(x - 1, y1 - 1, x + 1, y1 + 1), 8)
            c.dot(x, y1, 6)
        else:
            O(c, star(x, y1, 4, 2, 4), MAG, spec=None)
            c.dot(x, y1, 28)
    charm(38, 36, 46, 0)
    charm(45, 40, 53, 1)
    charm(52, 38, 51, 2)
    charm(57, 28, 38, 0)
    charm(31, 38, 49, 2)
    # 몸: 라임 외계인
    # 다리
    for x0, x1 in ((16, 18), (23, 25)):
        O(c, rect(x0, 47, x1, 58), LIM, hl=0, sh=1)
    O(c, ell(16, 60, 5, 2), MAG, spec=(13, 59))
    O(c, ell(25, 60, 5, 2), MAG, spec=(22, 59))
    # 몸통(조끼)
    torso = ell(21, 41, 8, 8)
    O(c, torso, LIM, hl=1, sh=1)
    vest = poly([(14, 38), (20, 38), (20, 48), (14, 46)]) & torso
    c.a[vest] = 5
    c.vline(21, 38, 47, 6)
    c.dots([(18, 41), (18, 44)], 27)
    # 팔(앞으로 부적 줄 움켜쥠)
    arm = tent([(14, 39), (10, 44), (14, 48)], 2, 1.6)
    O(c, arm, LIM, hl=0)
    O(c, disc(14, 48, 2), LIM)
    c.vline(14, 49, 53, 29)
    coin(c, 14, 55, 3)
    # 머리: 큰 얼굴
    head = ell(21, 24, 12, 11)
    O(c, head, LIM, hl=2, sh=2)
    # 능글맞은 눈(반쯤 감김)
    for ex in (16, 27):
        O(c, disc(ex, 25, 4), [30, 31, 31, 31], hl=0)
        c.fill(disc(ex + 1, 26, 2), 6)
        c.dot(ex, 25, 31)
        c.fill(rect(ex - 5, 20, ex + 4, 22), 15)  # 처진 눈꺼풀
        c.hline(ex - 5, ex + 4, 22, 6)
    # 눈썹 한쪽 올림
    c.hline(11, 17, 18, 15); c.stroke((24, 18), (30, 16), 15)
    # 능글 미소 + 이빨
    c.dots([(14, 32), (15, 33), (16, 34), (17, 34), (18, 34), (19, 34), (20, 34), (21, 34), (22, 33), (23, 32)], 6)
    c.fill(rect(17, 33, 19, 33), 31)
    c.dot(23, 33, 31) if False else None
    # 뾰족 귀 + 중절모
    O(c, poly([(8, 22), (3, 17), (10, 18)]), LIM)
    O(c, poly([(34, 20), (38, 14), (32, 16)]), LIM) if False else None
    O(c, rect(12, 10, 30, 15), VIO, spec=(13, 11), hl=1)
    O(c, rect(8, 14, 34, 16), [4, 19, 20, 21])
    c.hline(12, 30, 14, 8)
    # 볼 홍조
    c.dot(13, 29, 18); c.dot(30, 29, 18)
    plus(c, 5, 40, 21) if False else None
    sparks(c, [(60, 18), (6, 48), (62, 46)], 21)
    return c.finish()


SCENES = [
    ('event_backalley_dealer', scene_backalley_dealer),
    ('event_overdue_notice', scene_overdue_notice),
    ('event_curse_shrine', scene_curse_shrine),
    ('event_ominous_gift', scene_ominous_gift),
    ('event_curse_market', scene_curse_market),
    ('event_debt_octopus', scene_debt_octopus),
    ('event_hex_tattoo', scene_hex_tattoo),
]
ALIENS = [
    ('alien_hex_slug', alien_hex_slug),
    ('alien_jinx_peddler', alien_jinx_peddler),
]


def main():
    ims, labels = [], []
    for nm, fn in SCENES:
        im = fn()
        p = os.path.join(ROOT, 'assets', 'events', nm + '.png')
        draw.save_asset(im, p, 'event')
        assert not pxlib.check_png(p, 64, 64), nm
        ims.append(im); labels.append(nm)
    for nm, fn in ALIENS:
        im = fn()
        p = os.path.join(ROOT, 'assets', 'aliens', nm + '.png')
        draw.save_asset(im, p, 'alien')
        assert not pxlib.check_png(p, 64, 64), nm
        ims.append(im); labels.append(nm)
    for rel in ('events/event_pawn_shop', 'events/event_vending_alien', 'aliens/alien_mush_shaman'):
        ims.append(Image.open(os.path.join(ROOT, 'assets', rel + '.png')).convert('RGBA'))
        labels.append(rel.split('/')[1])
    sh = pxlib.contact_sheet(ims, labels, scale=5, cols=4)
    os.makedirs(os.path.join(ROOT, 'out', 'art'), exist_ok=True)
    sh.save(os.path.join(ROOT, 'out', 'art', 'missing_scenes.png'))
    # 1/1 크기 시트
    small = pxlib.contact_sheet(ims, None, scale=1, cols=6)
    small.save(os.path.join(ROOT, 'out', 'art', 'missing_scenes_1x.png'))


if __name__ == '__main__':
    main()
