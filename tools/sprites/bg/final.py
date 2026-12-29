"""최종막 '공허 카지노(하우스)' — far: 검은 벨벳 드레이프 + 네온 룰렛(포켓이 돌며 순환) + 마퀴 전구 /
mid: 떠다니는 카드·별 칩(낮은 위치일수록 공허로 가라앉아 어두워짐) / near: 테이블 가장자리 + 별 칩 더미.
주 램프 magenta+violet, 보조 yellow. far 사이클 그룹: DEEP(벨벳 드레이프 가로 흐름) · ROUL[9,20,30,24](룰렛 포켓) · LINES[27,28].
"""
import math
import numpy as np
import bglib as B
import shapes as S
from bglib import XX, YY, T

VELVET = [1, 2]                # 검은 벨벳(ΔL 6.0) — UIQ2: 보라(6) 제거, 막 색은 plum 워시·금테가 맡는다
ROUL = [7, 11, 29]             # UIQ2: 룰렛 L* ≤ 40(마젠타_1·시안_1·회보라_1, ΔL ≤ 7.6) — 상단 HUD 글자와 대비 확보
LINES = [27, 28]               # 네온 간판선(옐로 3↔4)
CX, CY = 322, 52
DIM = np.arange(33, dtype=np.uint8)
for a_, b_ in ((7, 5), (11, 2), (29, 5), (27, 26), (28, 26)):
    DIM[a_] = b_


def card(face_col, pip_col, tilt, rng):
    """카드 스프라이트(20×28) → 기울인 인덱스 배열."""
    w, h = 20, 28
    a = np.full((h, w), T, dtype=np.uint8)
    yy, xx = np.mgrid[0:h, 0:w]
    inside = np.ones((h, w), dtype=bool)
    for (cy_, cx_) in ((0, 0), (0, w - 1), (h - 1, 0), (h - 1, w - 1)):
        inside[cy_, cx_] = False
    a[inside] = 6
    a[1:h - 1, 1:w - 1][inside[1:h - 1, 1:w - 1]] = face_col
    a[3:5, 3:6] = pip_col
    a[h - 5:h - 3, w - 6:w - 3] = pip_col
    # 가운데 별 핍(5각)
    tmp = np.full((h, w), T, dtype=np.uint8)
    cx = w / 2.0 - 0.5
    cy = h / 2.0 - 0.5
    ang = np.arctan2(yy - cy, xx - cx) + math.pi / 2
    rr = np.hypot(xx - cx, yy - cy)
    t = np.abs(np.mod(ang, 2 * math.pi / 5) - math.pi / 5) / (math.pi / 5)
    m = rr <= 8.6 * (0.42 + 0.58 * (1 - t))
    a[m] = pip_col
    if tilt == 0:
        return a
    # 최근접 회전
    c, s = math.cos(tilt), math.sin(tilt)
    size = 38
    out = np.full((size, size), T, dtype=np.uint8)
    for y in range(size):
        for x in range(size):
            dx, dy = x - size / 2.0 + 0.5, y - size / 2.0 + 0.5
            sx = c * dx + s * dy + w / 2.0
            sy = -s * dx + c * dy + h / 2.0
            ix, iy = int(math.floor(sx)), int(math.floor(sy))
            if 0 <= ix < w and 0 <= iy < h:
                out[y, x] = a[iy, ix]
    return out


def chip(r, rim, notch, field, star):
    """별 칩: 지름 2r+1, 가장자리 6개 노치, 가운데 별."""
    n = 2 * r + 1
    a = np.full((n, n), T, dtype=np.uint8)
    yy, xx = np.mgrid[0:n, 0:n]
    d = np.hypot(xx - r, yy - r)
    th = np.arctan2(yy - r, xx - r)
    a[d <= r] = 6
    a[d <= r - 1] = rim
    notchm = (d > r - 3.2) & (d <= r - 1) & (np.cos(th * 6) > 0.45)
    a[notchm] = notch
    a[d <= r - 3.2] = field
    ang = th + math.pi / 2
    t = np.abs(np.mod(ang, 2 * math.pi / 5) - math.pi / 5) / (math.pi / 5)
    m = d <= (r - 4.2) * (0.45 + 0.55 * (1 - t))
    a[m] = star
    return a


def build():
    sc = B.Scene("final", "최종막 공허 카지노")
    rng = np.random.default_rng(1004)

    # ---- 벨벳 드레이프: DEEP 순환을 세로 주름 위상으로(좌우로 흐름)
    fold = XX + 14 * np.sin(YY / 41.0 + XX / 140.0) + 5 * np.sin(YY / 13.0)
    sky = B.ring_phase(np.floor(fold / 21.0), VELVET)
    lvl = np.clip(np.floor((YY + 8 * np.sin(XX / 37.0) + 5 * np.sin(XX / 13.0 + 1) + 0.35 * np.abs(XX - CX)) / 16.0) - 7, 0, 2).astype(np.int64)
    bright = sky.copy()

    # ---- 룰렛
    r, th = B.polar(CX, CY)
    R = 70
    npk = 36
    pk = np.floor((th + math.pi) / (2 * math.pi) * npk).astype(np.int64)
    pocket = (r >= 44) & (r < R - 6)
    bright[pocket] = B.ring_phase(pk, ROUL)[pocket]
    sep = pocket & ((np.mod((th + math.pi) / (2 * math.pi) * npk, 1.0) * (r * 2 * math.pi / npk)) < 1.2)
    bright[sep] = 0
    # 포켓 바깥 림 + 안쪽 림
    bright[(r >= R - 6) & (r < R - 3)] = 0
    bright[(r >= R - 3) & (r < R)] = 22
    bright[(r >= R - 3) & (r < R - 2)] = 26
    bright[(r >= R) & (r < R + 2)] = 0
    bright[(r >= 40) & (r < 44)] = 0
    bright[(r >= 38) & (r < 40)] = 22
    # 안쪽: 어두운 콘 + 별 장식 + 허브
    cone = (r < 38)
    bright[cone] = np.where(np.floor(r[cone] / 7.0) % 2 == 0, 1, 2)
    for k in range(10):
        ang = k * 2 * math.pi / 10 + 0.3
        S.star5(bright, CX + 27 * math.cos(ang), CY + 27 * math.sin(ang), 4.5, 26, 25)
    hub = r < 13
    bright[hub] = 26
    bright[hub & (r >= 9)] = 22
    bright[(r < 7)] = B.sphere_shade(None, np.clip((XX - CX) / 7.0, -1, 1), np.clip((YY - CY) / 7.0, -1, 1), [22, 23, 25], edges=(0.2, 0.7))[(r < 7)]
    bright[(np.abs(XX - CX) < 1.1) & (r < 36) & (r > 13)] = 22
    bright[(np.abs(YY - CY) < 1.1) & (r < 36) & (r > 13)] = 22
    # 공(흰 구슬)
    bb = np.hypot(XX - (CX + 62 * math.cos(-0.7)), YY - (CY + 62 * math.sin(-0.7))) < 2.6
    bright[bb] = 31
    # 마퀴 전구(룰렛 바깥, 2×2): 체이스
    for k in range(60):
        ang = k * 2 * math.pi / 60
        bx, by = int(round(CX + (R + 8) * math.cos(ang))), int(round(CY + (R + 8) * math.sin(ang)))
        if 0 <= by < B.H - 2:
            bright[by:by + 2, bx:bx + 2] = LINES[k % 2]
    # 바깥 네온 링
    lm = np.abs(r - (R + 14)) < 0.55
    bright[lm] = B.ring_phase(np.floor((th + math.pi) / (2 * math.pi) * 90), LINES)[lm]
    # 별(작은 점) — 공허의 먼지
    sm = (r > R + 20) & (YY > 28) & (lvl == 0)
    for i, (x, y) in enumerate(B.star_points(rng, 70, sm, 15)):
        if i % 6 == 0:
            S.sparkle(bright, x, y, 2, 25, 31)
        else:
            bright[y, x] = 25 if i % 3 else 31

    far = bright.copy()
    hot = ~np.isin(bright, VELVET + [0])
    m1 = hot & (lvl == 1)
    far[m1] = DIM[bright][m1]
    stat = hot & (lvl == 1) & ~np.isin(bright, ROUL + LINES)
    far[stat] = B.shift(bright, 2)[stat]
    far[lvl >= 2] = sky[lvl >= 2]
    hor = 236
    far[hor:, :] = B.ring_phase(np.floor((XX[hor:, :] + YY[hor:, :] * 0.3) / 21.0), VELVET)
    far[240:242, :] = B.ring_phase(np.floor(XX / 7.0), LINES)[240:242, :]
    # UIQ2: 룰렛 둘레 orange_1(22) 금빛 워시 — 하늘(벨벳 링) 픽셀에만, 바깥으로 갈수록 성기게
    skym = np.isin(far, B.DEEP2) & (YY < 236)
    B.wash(far, skym, 22, B.halo_density(CX, CY, R + 12, 190, 0.3, 1.0) * np.clip((126 - YY) / 28.0, 0, 1))
    sc.set("far", far.astype(np.uint8))
    sc.cycle("deep", "far", VELVET, fps=2, dir=1, note="벨벳 드레이프(가로로 흐름)")
    sc.cycle("roulette", "far", ROUL, fps=2, dir=1, note="룰렛 포켓 회전(원주 방향)")
    sc.cycle("lines", "far", LINES, fps=6, dir=1, thin=True, note="네온 간판선·마퀴 전구")
    sc.extra["wobble"] = None

    # ---- mid: 떠 있는 카드·별 칩
    mid = B.canvas(T)
    cards = [(60, 54, 0.35, 25, 22), (118, 96, -0.28, 31, 24), (176, 40, 0.1, 31, 22), (470, 44, -0.4, 31, 24),
             (532, 92, 0.3, 25, 22), (590, 50, -0.15, 31, 22), (28, 128, -0.5, 31, 24), (618, 138, 0.45, 31, 24)]
    for (x, y, tl, fc, pc) in cards:
        spr = card(fc, pc, tl, rng)
        B.stamp(mid, spr, x - spr.shape[1] // 2, y - spr.shape[0] // 2)
    chips = [(98, 30, 7, 26, 31, 22, 27), (206, 100, 6, 9, 31, 7, 10), (437, 118, 7, 24, 31, 23, 25), (556, 28, 6, 26, 31, 22, 27),
             (20, 76, 6, 9, 31, 7, 10), (630, 90, 7, 24, 31, 23, 25), (160, 138, 6, 26, 31, 22, 27), (498, 132, 6, 9, 31, 7, 10)]
    for (x, y, rr_, rim, notch, field, star) in chips:
        spr = chip(rr_, rim, notch, field, star)
        B.stamp(mid, spr, x - rr_, y - rr_)
    # 낮은 위치일수록 공허로 가라앉아 어둡게(정숙 영역 규칙)
    mlvl = np.clip(np.floor((YY - 96) / 22.0) + 1, 0, 4).astype(np.int64)
    mid = B.darken_lvl(mid, np.where(mid != T, mlvl, 0)).astype(np.uint8)
    mid[(mlvl >= 4) & (mid != T)] = T
    sc.set("mid", mid)

    # ---- near: 테이블 가장자리 + 별 칩 더미
    near = B.canvas(T)
    fy = 244
    felt = np.full((B.H, B.W), 2, dtype=np.uint8)
    felt[YY >= fy + 54] = 1
    for gy in range(fy + 30, B.H, 46):                    # 은은한 별 자수
        for gx in range(24 + (gy // 46 % 2) * 24, B.W, 48):
            tmpl = np.full((B.H, B.W), T, dtype=np.uint8)
            S.star5(tmpl, gx, gy, 6, 3)
            felt[tmpl != T] = np.where(felt[tmpl != T] == 1, 2, 5)
    near[fy:, :] = felt[fy:, :]
    # 테이블 레일(쿠션)
    near[fy:fy + 3, :] = 22
    near[fy + 3:fy + 6, :] = 5
    near[fy + 6:fy + 8, :] = 6
    near[fy:fy + 1, :] = 26
    # 별 칩 더미(좌하·우하)
    for (sx, base, n) in ((44, 352, 7), (500, 354, 5), (474, 354, 3)):
        for k in range(n):
            y = base - k * 5
            col = (26, 9, 24)[(k + sx) % 3]
            rr_ = 13
            ell = ((XX - sx) / rr_) ** 2 + ((YY - y) / 5.5) ** 2 <= 1
            near[ell] = 6
            ell2 = ((XX - sx) / (rr_ - 1)) ** 2 + ((YY - y) / 4.5) ** 2 <= 1
            near[ell2] = col
            near[ell2 & (YY > y + 1)] = {26: 22, 9: 7, 24: 23}[col]
        top = base - (n - 1) * 5
        ell3 = ((XX - sx) / 9.0) ** 2 + ((YY - top) / 3.4) ** 2 <= 1
        near[ell3] = 28
    sc.set("near", near.astype(np.uint8))
    return sc


if __name__ == "__main__":
    m = build().write()
    print("final", m["color_count"], m["colors"])
