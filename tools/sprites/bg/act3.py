"""3막 '글리치 성당' — far: 깨진 스테인드글라스 장미창·랜싯 창(사이클링) + 스캔라인 벽 + 글리치 행 찢김 + 색수차 /
mid: 고딕 기둥·아치·신도석 / near: 원근 바닥 줄 + 유리 파편.  주 램프 cyan+lime, 보조 magenta.
far 사이클 그룹: DEEP(스캔라인 롤: 가로 띠 6px 가 아래로 흐름) · GLASS[9,12,16](유리 조각 색 순환) · LINES3[13,17,27].
"""
import math
import numpy as np
import bglib as B
import shapes as S
from bglib import XX, YY, T

GLASS = [26, 12, 16]           # 금·시안·라임 등명도(ΔL ≤ 8.2) — UIQ2: 마젠타는 색수차 가장자리에만
LINES = [13, 17, 27]           # 가는 선(ΔL ≤ 2)
FR_L, FR_R = 10, 14            # 색수차 가장자리(정적): 왼쪽 마젠타, 오른쪽 시안
CX = 322


def voronoi(x0, y0, x1, y1, seeds, ref=None):
    """영역 안 보로노이: (최근접 id, 가장자리 마스크). seeds: [(x,y)]"""
    ys, xs = np.mgrid[y0:y1, x0:x1].astype(np.float32)
    ds = np.stack([np.hypot(xs - sx, ys - sy) for sx, sy in seeds], axis=0)
    order = np.argsort(ds, axis=0)
    d1 = np.take_along_axis(ds, order[:1], axis=0)[0]
    d2 = np.take_along_axis(ds, order[1:2], axis=0)[0]
    return order[0], (d2 - d1) < 1.6


def build():
    sc = B.Scene("act3", "3막 글리치 성당")
    rng = np.random.default_rng(1003)

    # ---- 벽: 스캔라인(가로 띠 6px, 위→아래 롤) — DEEP 순환
    wob = 2.0 * np.sin(XX / 97.0)
    sky = B.ring_phase(np.floor((YY + wob) / 6.0), B.DEEP2)
    lvl = np.clip(np.floor((YY + 9 * np.sin(XX / 33.0) + 5 * np.sin(XX / 11.0 + 1) + 0.05 * np.abs(XX - CX)) / 16.0) - 8, 0, 2).astype(np.int64)
    bright = sky.copy()

    # ---- 장미창 (12겹 만화경 + 보로노이 유리 조각)
    RC = (CX, 72)
    RR = 56
    r, th = B.polar(*RC)
    n = 12
    seg = 2 * math.pi / n
    rot = -math.pi / 2 - seg / 2
    kk = np.floor(np.mod(th - rot, 2 * math.pi) / seg).astype(np.int64)   # 쐐기 번호
    a = np.abs(np.mod(th - rot, seg) - seg / 2)
    u, v = r * np.cos(a), r * np.sin(a)
    x0, x1, y0, y1 = RC[0] - RR - 8, RC[0] + RR + 9, RC[1] - RR - 8, RC[1] + RR + 9
    ys0 = max(0, y0)
    seeds = [(int(rng.integers(8, 50)), int(rng.integers(0, 14))) for _ in range(7)]
    seeds = [(14, 4), (26, 9), (38, 3), (44, 12), (20, 15), (33, 16), (50, 6), (8, 10)]
    # 보로노이를 쐐기 좌표(u,v)에서 계산: 영역 전체에 대해 벡터화
    ds = np.stack([np.hypot(u - sx, v - sy) for sx, sy in seeds], axis=0)
    order = np.argsort(ds, axis=0)
    sid = order[0]
    d1 = np.take_along_axis(ds, order[:1], axis=0)[0]
    d2 = np.take_along_axis(ds, order[1:2], axis=0)[0]
    lead = (d2 - d1) < 1.5
    glass_ph = sid + (kk % 2)                       # 인접 쐐기는 위상이 하나씩 다름(깨진 느낌)
    gl = B.ring_phase(glass_ph, GLASS)
    rose = (r < RR)
    bright[rose] = gl[rose]
    bright[rose & lead] = 0
    # 외곽 테두리 링(석재, rim 4) + 안쪽 링
    ringm = (r >= RR) & (r < RR + 5)
    bright[ringm] = 0
    bright[(r >= RR + 1) & (r < RR + 2)] = 4
    bright[(r >= 21) & (r < 23) & rose] = 0
    bright[(r >= 15) & (r < 21)] = 0
    # 깨진 조각(구멍): 특정 쐐기의 일부가 비어 하늘이 비친다
    for kh, (ra, rb) in ((2, (30, 58)), (7, (22, 46)), (9, (36, 58)), (4, (44, 58))):
        hole = rose & (kk == kh) & (r > ra) & (r < rb) & (v > 8) & (v < 26)
        bright[hole] = sky[hole]
    # 가운데 눈알
    S.eye(bright, RC[0] - 12, RC[1] - 8, 24, 16, iris=13, pupil=0, white=31, edge=0)

    # ---- 랜싯 창 2 (좌우)
    for xc in (128, 516):
        wmask = arch_like(xc, 108, 40, 66)
        seeds2 = [(xc - 13 + int(rng.integers(-5, 5)), 36 + k * 9 + int(rng.integers(-3, 3))) for k in range(8)] + \
                 [(xc + 12 + int(rng.integers(-5, 5)), 40 + k * 9 + int(rng.integers(-3, 3))) for k in range(8)]
        ds2 = np.stack([np.hypot(XX - sx, YY - sy) for sx, sy in seeds2], axis=0)
        o2 = np.argsort(ds2, axis=0)
        d1b = np.take_along_axis(ds2, o2[:1], axis=0)[0]
        d2b = np.take_along_axis(ds2, o2[1:2], axis=0)[0]
        gph = o2[0] + (YY // 40).astype(np.int64)
        g2 = B.ring_phase(gph, GLASS)
        bright[wmask] = g2[wmask]
        bright[wmask & ((d2b - d1b) < 1.5)] = 0
        # 석재 테두리
        wo = arch_like(xc, 108 + 3, 40 + 8, 66)
        bright[wo & ~wmask] = 0
        bright[(wo & ~wmask) & (XX < xc) & (np.abs(XX - (xc - 27)) < 2)] = 4
        # 구멍 몇 개
        for hy, hx in ((60, -9), (84, 10), (100, -4)):
            hm = wmask & (np.hypot(XX - (xc + hx), YY - hy) < 7)
            bright[hm] = sky[hm]

    # ---- 글리치: 행 블록 찢김 (정적 고정, 창 영역 위쪽)
    blocks = ((46, 52, 7), (66, 71, -12), (92, 99, 9), (118, 123, -6), (30, 34, 5), (82, 85, 14))
    off = np.zeros(B.H, dtype=np.int64)
    for ya, yb, dxo in blocks:
        off[ya:yb] = dxo
    glitched = B.rows_offset(bright, off)
    # 찢김 블록 내부는 창이 밀린 부분 + 원본 테두리 잔상
    bright = glitched
    # 색수차: 밝은 면(유리) 윤곽에 마젠타(왼)/시안(오른) 1~2px 가장자리
    glass_m = np.isin(bright, GLASS)
    left_edge = np.roll(glass_m, 2, axis=1) & ~glass_m & ~np.isin(bright, [0, 4])
    right_edge = np.roll(glass_m, -2, axis=1) & ~glass_m & ~np.isin(bright, [0, 4])
    bright[right_edge & (lvl == 0)] = FR_R
    bright[left_edge & (lvl == 0) & ~right_edge] = FR_L
    # 가는 네온 선: 장미창 바깥 링
    lm = (np.abs(r - (RR + 9)) < 0.55) & (YY < 150)
    bright[lm] = B.ring_phase(np.floor((th + math.pi) / (2 * math.pi) * 60), LINES)[lm]

    far = bright.copy()
    hot = ~np.isin(bright, B.DEEP2 + [0, 4, 31, FR_L, FR_R])
    m1 = hot & (lvl == 1)
    far[m1] = B.shift(bright, 1)[m1]
    m1b = np.isin(bright, [0, 4, 31, FR_L, FR_R]) & (lvl == 1)
    far[m1b] = np.where(np.isin(bright[m1b], [FR_L, FR_R]), sky[m1b], bright[m1b])
    far[lvl >= 2] = sky[lvl >= 2]
    hor = 236
    far[hor:, :] = B.ring_phase(np.floor(YY[hor:, :] / 6.0), B.DEEP2)
    far[240:242, :] = B.ring_phase(np.floor(XX / 7.0), LINES)[240:242, :]
    # UIQ2: 장미창 둘레 cyan_1 역광 워시(하늘 링 픽셀에만). 바깥 링은 가늘게 사라진다.
    skym = np.isin(far, B.DEEP2) & (YY < 236)
    B.wash(far, skym, 11, B.halo_density(RC[0], RC[1], 60, 165, 0.7, 1.0) * np.clip((126 - YY) / 28.0, 0, 1))
    sc.set("far", far.astype(np.uint8))
    sc.cycle("deep", "far", B.DEEP2, fps=2, dir=1, note="스캔라인 롤(가로 6px 띠가 아래로)")
    sc.cycle("glass", "far", GLASS, fps=1, dir=1, note="스테인드글라스 조각 색 순환(등명도)")
    sc.cycle("lines", "far", LINES, fps=6, dir=1, thin=True, note="가는 네온 링·바닥선")
    sc.extra["wobble"] = None

    # ---- mid: 고딕 기둥·아치 + 신도석
    mid = B.canvas(T)
    pil = dict(body=3, shade=2, rim=4)
    for xp, flip in ((22, False), (618, True)):
        for y in range(0, 240):
            w = 30
            xa, xb = xp - w // 2, xp + w // 2
            xa, xb = max(0, xa), min(B.W, xb)
            mid[y, xa:xb] = 3
            sh = xb - 9 if not flip else xa
            if not flip:
                mid[y, sh:xb] = 2
                mid[y, xa:xa + 2] = 4
            else:
                mid[y, xa:xa + 9] = 2
                mid[y, xb - 2:xb] = 4
        # 주두·기단
        for (ya, yb, ww) in ((18, 30, 42), (30, 38, 36), (226, 240, 40), (216, 226, 34)):
            xa, xb = max(0, xp - ww // 2), min(B.W, xp + ww // 2)
            mid[ya:yb, xa:xb] = 3
            mid[ya:yb, xb - 6:xb] = 2 if not flip else 3
            mid[ya, xa:xb] = 4
        # 기둥 홈 줄
        mid[40:216, xp - 3:xp - 2] = 2
        mid[40:216, xp + 3:xp + 4] = 1
    # 아치 리브: 기둥 주두에서 안쪽으로 뾰족하게 휘는 굵은 선
    for sgn, xp in ((1, 22), (-1, 618)):
        for t in np.linspace(0, 1, 400):
            ax = xp + sgn * (14 + t * 120)
            ay = 22 - 60 * (t ** 1.8) + 0
            ay = 22 + 90 * (1 - np.sqrt(max(0.0, 1 - t * t))) * -1 + 0
            ay = 22 - 20 * np.sin(t * math.pi * 0.5) * 3.2
            for th_ in range(0, 5):
                xi, yi = int(round(ax)), int(round(ay)) + th_
                if 0 <= xi < B.W and 0 <= yi < B.H:
                    mid[yi, xi] = 3 if th_ < 3 else 2
    # 신도석(낮은 대비의 직사각 등받이 줄)
    for row, (yy_, h_) in enumerate(((212, 20), (226, 12))):
        for k in range(8):
            xa = 70 + k * 62 + row * 20
            if 170 < xa < 480:
                continue
            mid[yy_:yy_ + h_, xa:xa + 44] = 2
            mid[yy_:yy_ + 2, xa:xa + 44] = 3
            mid[yy_ + h_ - 2:yy_ + h_, xa:xa + 44] = 1
    # 떠다니는 유리 파편(마름모/삼각)
    for i in range(18):
        x, y = int(rng.integers(8, B.W - 8)), int(rng.integers(30, 130))
        if abs(x - CX) < 70 and y < 140 and False:
            continue
        col = (12, 16, 26, 11, 15)[i % 5]
        s_ = int(rng.integers(2, 4))
        for dy_ in range(-s_, s_ + 1):
            wdt = s_ - abs(dy_)
            mid[y + dy_, x - wdt:x + wdt + 1] = col
    mid[240:, :] = T
    mid = B.remap(mid, {3: 11, 4: 12})                       # UIQ2: 성당 석재를 보라 대신 cyan_1/cyan_2 로
    sc.set("mid", mid.astype(np.uint8))

    # ---- near: 원근 바닥 줄 + 파편
    near = B.canvas(T)
    fy = 244
    floor = np.full((B.H, B.W), 1, dtype=np.uint8)
    floor[YY >= fy + 54] = 0
    vx, vy = CX, 150
    ang = np.arctan2(YY - vy, XX - vx)
    rad = np.hypot(XX - vx, YY - vy)
    for k in range(-12, 13):
        a0 = math.pi / 2 + k * 0.17
        d = np.abs(np.sin(ang - a0)) * rad
        floor[(d < 0.55) & (YY > fy + 2)] = 2
    for k in range(5):
        yk = fy + 6 + int(18 * (1.55 ** k))
        floor[(np.abs(YY - yk) < 0.5)] = 2
    near[fy:, :] = floor[fy:, :]
    near[fy:fy + 2, :] = 11
    for i in range(24):
        x, y = int(rng.integers(6, B.W - 6)), int(rng.integers(256, 354))
        col = (11, 15, 7, 12)[i % 4]
        near[y:y + 2, x:x + 3] = col
    sc.set("near", near.astype(np.uint8))
    return sc


def arch_like(xc, y_bot, w, y_spring):
    """뾰족 아치: 가장자리에서 반지름 w 인 두 원호가 xc 위에서 만난다."""
    dx = np.abs(XX - xc)
    inside = dx <= w / 2.0
    # 중심(xc ∓ w/2, y_spring), 반지름 w → x 에서 원호 y
    cxo = np.where(XX < xc, xc + w / 2.0, xc - w / 2.0)
    arc = np.sqrt(np.clip(w * w - (XX - cxo) ** 2, 0, None))
    top = y_spring - arc
    return inside & (YY >= top) & (YY <= y_bot)


if __name__ == "__main__":
    m = build().write()
    print("act3", m["color_count"], m["colors"])
