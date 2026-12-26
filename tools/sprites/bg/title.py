"""허브/타이틀 — far: 줄리아 집합 메달리온(이스케이프 횟수 → 색상환 링 순환, 아래로 내려오면 DEEP 로 저대비 전환) +
24줄기 방사선 + 12겹 만화경 꽃잎 링 / mid: 버섯 숲 실루엣(좌우 군락, 중앙 메뉴 영역은 비움).
로고(상단 y≈48)·메뉴(중앙 y 150~300) 뒤라서 아래쪽은 저대비. 사이클: DEEP · MIDH · GLOW(bg_glow 원본).
"""
import math
import numpy as np
import bglib as B
import shapes as S
from bglib import XX, YY, T

MIDH = B.MIDH                   # [4,7,29,15,11,22] ΔL ≤ 7.6
GLOW = B.GLOW                   # [9,20,13,17]
CX, CY = 320, 92


def build():
    sc = B.Scene("title", "허브/타이틀")
    rng = np.random.default_rng(1000)
    r, th = B.polar(CX, CY)
    seg = 2 * math.pi / 12
    a12 = np.abs(np.mod(th + math.pi / 2 - seg / 2, seg) - seg / 2)       # 12겹 접기(중앙 위)

    # 방사선(24줄기): DEEP, 각도 위상 → 회전하며 흐름
    ray_ph = np.floor((th + math.pi) / (2 * math.pi) * 24 * 1.0 + 0.35 * np.sin(r / 31.0))
    rays = B.ring_phase(ray_ph, B.DEEP)
    bright = rays.copy()

    # 줄리아 메달리온 — c=-0.70+0.27i, 반지름 108
    JR = 108
    esc, trap = B.julia_escape(CX, CY, 80.0, complex(-0.70, 0.27), iters=22, trap_pt=0.25)
    inside_set = esc == 0
    med = r < JR
    lvl = np.clip(np.floor((YY - 96 + 9 * np.sin(XX / 37.0) + 5 * np.sin(XX / 13.0)) / 22.0) + 1, 0, 2).astype(np.int64)
    ph = np.where(inside_set, np.floor(np.clip(trap, 0, 3) * 7.0), esc + 5)
    ph = B.mode_filter(ph.astype(np.int32), 5)
    ring_hi = B.ring_phase(ph, MIDH)
    ring_lo = B.ring_phase(B.mode_filter(ph.astype(np.int32), 11), B.DEEP)
    fr = np.where(lvl == 0, ring_hi, ring_lo)
    bright[med] = fr[med]
    # 메달리온 테두리: 안쪽 void 링 + 얇은 GLOW 링 2개
    bright[(r >= JR) & (r < JR + 3)] = 0
    for rad, per in ((JR + 5, 60), (JR + 30, 90)):
        lm = np.abs(r - rad) < 0.55
        bright[lm & (lvl < 2)] = B.ring_phase(np.floor((th + math.pi) / (2 * math.pi) * per), GLOW)[lm & (lvl < 2)]
    # 12겹 만화경 꽃잎 링(정적 마젠타/바이올렛 3단): 쐐기마다 렌즈형 꽃잎
    pl = JR + 8 + 30 * np.cos(6 * a12)
    petal = (r > JR + 8) & (r < pl)
    bright[petal] = 19
    bright[petal & (r < JR + 8 + 0.62 * (pl - JR - 8))] = 8
    bright[petal & (r < JR + 8 + 0.28 * (pl - JR - 8))] = 7
    bright[petal & (r > JR + 8 + 0.9 * (pl - JR - 8)) & (a12 < 0.12)] = 21
    # 별
    star_mask = (r > JR + 34) & (YY < 230) & (YY > 6)
    for i, (x, y) in enumerate(B.star_points(rng, 90, star_mask, 16)):
        if i % 8 == 0:
            S.sparkle(bright, x, y, 2, 21, 31)
        else:
            bright[y, x] = (21, 31, 21, 31)[i % 4]
    # 바닥: 가로 DEEP 띠(반사)
    ground = YY > 262
    gband = B.ring_phase(np.floor((YY * 1.0 + 3 * np.sin(XX / 41.0)) / 9.0), B.DEEP)
    bright[ground] = gband[ground]
    far = bright
    sc.set("far", far.astype(np.uint8))
    sc.cycle("deep", "far", B.DEEP, fps=2, dir=1, note="방사선 회전·바닥 반사 호흡")
    sc.cycle("fractal", "far", MIDH, fps=2, dir=1, note="줄리아 이스케이프 밴드(안쪽으로/바깥으로 흐름)")
    sc.cycle("glow", "far", GLOW, fps=6, dir=1, thin=True, note="메달리온 가는 링")
    sc.extra["wobble"] = None

    # ---- mid: 버섯 숲 (좌우 군락)
    mid = B.canvas(T)
    cm = dict(body=3, shade=2, hi=4, under=1, stem=2, stem_sh=1, spot=7, rim=19)
    cmf = dict(body=2, shade=1, hi=3, under=0, stem=1, stem_sh=0, spot=5, rim=4)
    ridge = 300 + 6 * np.sin(XX / 70.0) + 0.05 * np.abs(XX - CX) * 0
    for i in range(22):
        bx = int(rng.integers(0, 640))
        if 190 < bx < 450 and i % 3:
            continue
        cw = int(rng.integers(30, 56))
        S.mushroom(mid, bx, int(ridge[0, bx]) + 6, cw, int(cw * 0.5), int(rng.integers(30, 70)), int(rng.integers(6, 9)), cmf,
                   drips=[(int(rng.integers(-cw // 3, cw // 3)), int(rng.integers(6, 18)), 3) for _ in range(2)],
                   spots=[(int(rng.integers(-cw // 3, cw // 3)), -int(rng.integers(3, cw // 2 - 2)), 2, 1) for _ in range(3)])
    S.mushroom(mid, 54, 352, 112, 56, 168, 20, cm, drips=[(-40, 36, 6), (-12, 52, 6), (22, 28, 5), (42, 42, 6)],
               spots=[(-28, -26, 7, 3), (2, -40, 8, 3), (30, -22, 6, 3), (-6, -16, 5, 2)], lean=6)
    S.mushroom(mid, 584, 352, 100, 50, 150, 18, cm, drips=[(-36, 44, 6), (-6, 26, 5), (28, 56, 6), (44, 30, 5)],
               spots=[(-22, -24, 7, 3), (10, -36, 7, 3), (32, -14, 5, 2)], lean=-6, flip=True)
    S.mushroom(mid, 160, 340, 58, 30, 70, 11, cmf, drips=[(-14, 18, 4), (12, 24, 4)], spots=[(-10, -12, 4, 2), (8, -16, 4, 2)])
    S.mushroom(mid, 480, 338, 52, 27, 64, 10, cmf, drips=[(-12, 22, 4), (14, 14, 4)], spots=[(-8, -12, 4, 2), (10, -14, 3, 2)], flip=True)
    mid[ridge.astype(int)[0, 0]:, :][(YY[ridge.astype(int)[0, 0]:, :] > ridge[ridge.astype(int)[0, 0]:, :] + 6)] = 1
    sc.set("mid", mid.astype(np.uint8))
    return sc


if __name__ == "__main__":
    m = build().write()
    print("title", m["color_count"], m["colors"])
