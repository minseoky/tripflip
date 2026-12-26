"""1막 '용해하는 버섯 달' — far: 별밭+달+후광(사이클링) / mid: 버섯 실루엣 / near: 바닥 띠+포자.
주 램프 violet+magenta, 보조 lime. 실행: python3 tools/sprites/bg/act1.py
far 사이클 그룹: DEEP[1,2,3,6](하늘 호흡·정숙 영역) · HALO[9,20,12,16](달 후광) · LINES[13,17,27,14](가는 선) · TWINKLE[28,10].
"""
import math
import numpy as np
import bglib as B
import shapes as S
from bglib import XX, YY, T

HALO = [9, 20, 12, 16]         # 등명도 4색 후광(마젠타·바이올렛·시안·라임, ΔL ≤ 8)
LINES = [13, 17, 14]           # 가는 네온 선(시안·라임·페일시안, ΔL ≤ 5)
TWINKLE = [28, 10]
CX, CY, R = 322, 40, 86
CYC = set(HALO + LINES + TWINKLE + B.DEEP)
DIM = np.arange(33, dtype=np.uint8)           # 정숙 1단계 감광(사이클 색 → 어두운 정적 색)
for a_, b_ in ((9, 7), (20, 4), (12, 4), (16, 5), (13, 4), (17, 5), (14, 4), (31, 21), (21, 19)):
    DIM[a_] = b_


def moon_mask():
    """녹아내리는 달: 원 + 아래로 처지는 혀 + 가는 드립."""
    dx = XX - CX
    arc = np.sqrt(np.clip(R * R - dx * dx, 0, None))
    edge = CY + arc
    sag = np.zeros(B.W, dtype=np.float32)
    xs = np.arange(B.W, dtype=np.float32)
    for xc, w, a in ((-62, 16, 14), (-22, 13, 24), (24, 12, 18), (58, 11, 12), (82, 8, 8)):
        sag += a * np.exp(-((xs - (CX + xc)) / w) ** 2)
    edge = edge + sag[None, :] * (np.abs(dx) < R + 2)
    m = (YY <= edge) & (np.abs(dx) <= R)
    drips = [(-70, 5, 34), (-40, 4, 52), (-6, 5, 40), (30, 4, 58), (52, 5, 30), (74, 4, 40)]
    for dxx, wd, ln in drips:
        xc = CX + dxx
        y0 = CY + math.sqrt(max(0, R * R - dxx * dxx)) + 6
        m |= (np.abs(XX - xc) <= wd / 2.0) & (YY >= y0 - 10) & (YY <= y0 + ln)
        m |= ((XX - xc) ** 2 + (YY - (y0 + ln)) ** 2) <= (wd / 2.0 + 1.3) ** 2
    return m


def build():
    sc = B.Scene("act1", "1막 용해하는 버섯 달")
    rng = np.random.default_rng(1001)

    # ---------------------------------------------------------------- far
    wob = 9 * np.sin(XX / 53.0 + YY / 29.0) + 6 * np.sin(XX / 21.0 - YY / 37.0)
    sky = B.ring_phase(np.floor((YY * 0.9 + wob) / 15.0), B.DEEP)       # 하늘: DEEP 밴드(아래로 흐름)
    # 정숙 단계는 하늘 밴드 경계를 따라 내려간다(후광이 구름띠 뒤로 가라앉는 모양)
    lvl = np.clip(np.floor((YY * 0.9 + wob + 0.40 * np.abs(XX - CX)) / 15.0) - 7, 0, 2).astype(np.int64)
    bright = sky.copy()
    r, th = B.polar(CX, CY)
    rw = r + 2.2 * np.sin(th * 7 + 0.7) + 1.5 * np.sin(th * 13)
    # 후광: 동심 밴드(바깥으로 흐름)
    hm = (rw > R + 5) & (rw < R + 64)
    bright[hm] = B.ring_phase(np.floor((rw - R - 5) / 8.0), HALO)[hm]
    # 가는 네온 링(LINES)
    for rad in (R + 2,):
        lm = (np.abs(rw - rad) <= 0.5)
        gp = np.floor((th + math.pi) / (2 * math.pi) * 36)
        bright[lm] = B.ring_phase(gp, LINES)[lm]
    # 별
    star_mask = (r > R + 70) & (YY > 28) & (lvl <= 1)
    star_mask = (r > R + 70) & (YY > 28) & (lvl <= 0)
    pts = B.star_points(rng, 80, star_mask, 17)
    for i, (x, y) in enumerate(pts):
        k = i % 10
        if k < 3:
            bright[y, x] = TWINKLE[i % 2]
        elif k < 6:
            bright[y, x] = 31 if i % 4 else 21
        elif k < 9:
            bright[y, x] = 21
        else:
            S.sparkle(bright, x, y, 2, 21, 31)
    # 달 본체
    mm = moon_mask()
    ddx = np.clip((XX - CX) / R, -1.2, 1.2)
    ddy = np.clip((YY - CY) / R, -1.2, 1.4)
    rr = np.hypot(ddx, ddy)
    nx = np.where(rr > 1, ddx / np.maximum(rr, 1e-6), ddx)
    ny = np.where(rr > 1, ddy / np.maximum(rr, 1e-6), ddy)
    moon = B.sphere_shade(None, nx, ny, [19, 21, 31], light=(-0.5, -0.62), edges=(0.16, 0.80))
    bright[mm] = moon[mm]
    for (ax, ay, ar) in ((-40, 34, 17), (30, 44, 13), (-8, 66, 9), (58, 18, 9), (-74, 52, 8), (76, 60, 7), (12, 14, 6)):
        cx, cy = CX + ax, CY + ay
        d = np.hypot(XX - cx, YY - cy)
        inn = (d <= ar) & mm
        bright[inn] = 19
        sh = inn & (np.hypot(XX - cx + ar * 0.38, YY - cy + ar * 0.38) <= ar * 0.78)
        bright[sh] = 21
        bright[(d <= ar * 0.3) & mm & (XX < cx)] = 31
    streak = mm & (np.sin((XX - CX) / 5.5 + np.sin(YY / 9.0) * 1.6) > 0.94) & (YY > CY + 50)
    bright[streak] = 19
    # 정숙 단계: lvl1·2 는 사이클 색을 정적 감광, lvl3 은 하늘로 덮는다
    far = bright.copy()
    hot = ~np.isin(bright, B.DEEP)
    m1 = hot & (lvl == 1)
    far[m1] = DIM[bright][m1]
    far[lvl >= 2] = sky[lvl >= 2]
    # 지평선 원경 버섯 실루엣(void)
    hor = 236
    cols0 = dict(body=0, shade=0, hi=0, under=0, stem=0)
    for i in range(20):
        bx = int(18 + i * 34 + rng.integers(-8, 8))
        cw = int(rng.integers(14, 26))
        S.mushroom(far, bx, hor, cw, int(cw * 0.5), int(rng.integers(8, 18)), int(rng.integers(3, 5)), cols0,
                   drips=[(int(rng.integers(-cw // 3, cw // 3)), int(rng.integers(2, 6)), 2)])
    far[hor - 1:hor + 1, :] = 0
    far[hor:, :] = B.ring_phase(np.floor((XX * 0.35 + YY * 0.5) / 12.0), B.DEEP)[hor:, :]
    far[240:242, :] = B.ring_phase(np.floor(XX / 7.0), LINES)[240:242, :]
    sc.set("far", far.astype(np.uint8))
    sc.cycle("deep", "far", B.DEEP, fps=2, dir=1, note="하늘 호흡 밴드(정숙 영역 포함)")
    sc.cycle("halo", "far", HALO, fps=2, dir=1, note="달 후광 동심 밴드(바깥으로 흐름)")
    sc.cycle("lines", "far", LINES, fps=6, dir=1, thin=True, note="가는 네온 링·지평선")
    sc.cycle("twinkle", "far", TWINKLE, fps=1, dir=1, thin=True, note="별 반짝임 ≤1Hz")
    sc.extra["wobble"] = {"layer": "far", "y0": 0, "y1": 236, "amp": 2, "period_s": 4.0, "ydiv": 15.0}

    # ---------------------------------------------------------------- mid (버섯 실루엣 숲, 낮은 대비)
    mid = B.canvas(T)
    cm = dict(body=3, shade=2, hi=4, under=1, stem=2, stem_sh=1, spot=7, rim=4)
    cmf = dict(body=2, shade=1, hi=3, under=0, stem=1, stem_sh=0, spot=5)
    for i in range(16):
        bx = int(10 + i * 41 + rng.integers(-10, 10))
        cw = int(rng.integers(26, 44))
        ch = int(cw * rng.uniform(0.45, 0.6))
        sh = int(rng.integers(26, 50))
        S.mushroom(mid, bx, 236, cw, ch, sh, int(rng.integers(5, 8)), cmf,
                   drips=[(int(rng.integers(-cw // 3, cw // 3)), int(rng.integers(6, 16)), 3) for _ in range(2)],
                   spots=[(int(rng.integers(-cw // 3, cw // 3)), -int(rng.integers(3, ch - 2)), 2, 1) for _ in range(3)],
                   lean=int(rng.integers(-3, 4)))
    S.mushroom(mid, 30, 240, 92, 46, 118, 16, cm, drips=[(-34, 30, 5), (-8, 46, 5), (20, 22, 4), (36, 36, 5)],
               spots=[(-22, -22, 6, 3), (4, -34, 7, 3), (26, -18, 5, 2), (-4, -14, 4, 2)], lean=4)
    S.mushroom(mid, 618, 240, 84, 42, 104, 14, cm, drips=[(-30, 38, 5), (-4, 22, 4), (24, 50, 5), (40, 26, 4)],
               spots=[(-18, -20, 6, 3), (8, -30, 6, 3), (28, -12, 4, 2)], lean=-4, flip=True)
    mid[236:, :] = T
    sc.set("mid", mid.astype(np.uint8))

    # ---------------------------------------------------------------- near (바닥 띠 + 포자)
    near = B.canvas(T)
    fy = 244
    floor = np.full((B.H, B.W), 2, dtype=np.uint8)
    floor[(YY >= fy + 54)] = 1
    for (px, py, prx, pry) in ((90, 272, 52, 7), (300, 288, 70, 8), (520, 270, 60, 7), (180, 330, 70, 9), (460, 336, 80, 9)):
        e = ((XX - px) / prx) ** 2 + ((YY - py) / pry) ** 2
        floor[e <= 1.0] = 3
        floor[(e <= 1.0) & (e > 0.55) & (YY < py)] = 4
        floor[(e <= 0.16) & (XX < px)] = 3
    # 달빛 길: 달 아래 점액 바닥에 비친 세로 줄무늬(저대비)
    for k, yy_ in enumerate(range(fy + 8, 352, 6)):
        wd = int(34 - k * 1.1)
        if wd < 6:
            break
        off = int(4 * math.sin(k * 0.9))
        floor[yy_:yy_ + 2, CX - wd + off:CX + wd + off] = np.where(floor[yy_:yy_ + 2, CX - wd + off:CX + wd + off] == 1, 3, 4)
    near[fy:, :] = floor[fy:, :]
    near[fy:fy + 2, :] = 3
    sp = []
    for _ in range(90):
        x, y = int(rng.integers(4, B.W - 4)), int(rng.integers(34, 236))
        if abs(x - 322) < 120 and 120 < y < 236:
            continue
        sp.append((x, y))
    for i, (x, y) in enumerate(sp):
        col = (19, 11, 20, 16)[i % 4] if y < 120 else (19, 11)[i % 2]
        near[y:y + 2, x:x + 2] = col
        if i % 13 == 0 and y < 130:
            S.sparkle(near, x, y, 2, (13, 17, 20)[i // 13 % 3], 31)
    sc.set("near", near.astype(np.uint8))
    return sc


if __name__ == "__main__":
    sc = build()
    m = sc.write()
    print("act1", m["color_count"], m["colors"])
