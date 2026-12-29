"""2막 '만화경 사막' — far: 6겹 만화경 원 + 지평선 방사선(사이클링) / mid: 대칭 언덕·프랙탈 선인장 / near: 모래 띠.
주 램프 orange+yellow, 보조 cyan. far 사이클 그룹: DEEP(방사선 호흡) · WARM[24,26,12](만화경 밴드) · LINES.
"""
import math
import numpy as np
import bglib as B
import shapes as S
from bglib import XX, YY, T

WARM = [24, 26, 12]            # 오렌지·옐로·시안 등명도(ΔL ≤ 8.1)
LINES = [13, 17, 27, 14]
CX, CY = 322, 58
SEG = 6


def build():
    sc = B.Scene("act2", "2막 만화경 사막")
    rng = np.random.default_rng(1002)
    r, th = B.polar(CX, CY)
    # 만화경 접기 (쐐기 중앙이 위쪽)
    seg = 2 * math.pi / SEG
    rot = -math.pi / 2 - seg / 2
    a = np.abs(np.mod(th - rot, seg) - seg / 2)       # 0(쐐기 중앙) .. π/6(경계)

    # --- 하늘: 지평선 중심 방사선(DEEP 순환, 각도로 돈다)
    hx, hy = CX, 262
    r2, th2 = B.polar(hx, hy)
    rays = B.ring_phase(np.floor((th2 + math.pi) / (math.pi / 30.0) + 0.5 * np.sin(r2 / 40.0)), B.DEEP2)
    sky = rays
    lvl = np.clip(np.floor((YY + 11 * np.sin(XX / 31.0) + 7 * np.sin(XX / 12.0 + 1) + 0.4 * np.abs(XX - CX)) / 17.0) - 7, 0, 2).astype(np.int64)

    bright = sky.copy()
    R_OUT = 90
    flower = r + 13 * np.cos(6 * a)                    # 6엽 스캘럽
    ring_m = (flower > 56) & (r < R_OUT) & (flower > 50)
    bright[ring_m] = B.ring_phase(np.floor((flower - 56) / 7.0), WARM)[ring_m]
    # 꽃잎 끝 점(정적 옐로 크림)과 방사 스포크
    flower2 = r + 13 * np.cos(6 * a + math.pi)
    petal2 = (flower2 > 34) & (flower2 < 58)
    bright[petal2] = np.where(np.floor((flower2 - 34) / 8.0) % 2 == 0, 23, 22)[petal2]
    core = r < 34 + 5 * np.cos(6 * a)
    bright[core] = np.where(r[core] < 14, 28, np.where(r[core] < 24, 25, 23))
    # 가는 네온 링 두 개
    for rad in (R_OUT + 5,):
        lm = np.abs(flower - rad) <= 0.55
        gp = np.floor((th + math.pi) / (2 * math.pi) * 48)
        bright[lm] = B.ring_phase(gp, LINES)[lm]
    # 별 대신 모래먼지 반짝임(위쪽만)
    sm = (r > R_OUT + 14) & (YY > 28) & (lvl == 0)
    for i, (x, y) in enumerate(B.star_points(rng, 56, sm, 18)):
        if i % 4 == 0:
            S.sparkle(bright, x, y, 2, 25, 28)
        else:
            bright[y, x] = 28 if i % 3 else 25
    far = bright.copy()
    hot = ~np.isin(bright, B.DEEP2)
    m1 = hot & (lvl == 1)
    far[m1] = B.shift(bright, 2)[m1]
    far[lvl >= 2] = sky[lvl >= 2]
    # 지평선: 원경 모래 언덕(void) — 좌우 대칭
    hor = 236
    dxs = np.abs(XX - CX)
    ridge = 214 - (7 * np.sin(dxs / 41.0) + 4 * np.sin(dxs / 17.0 + 1.0) + 0.012 * dxs)
    far[(YY >= ridge) & (YY < hor)] = 0
    far[(YY >= ridge) & (YY < ridge + 1)] = 22 if False else far[(YY >= ridge) & (YY < ridge + 1)]
    far[hor:, :] = B.ring_phase(np.floor((XX * 0.35 + YY * 0.5) / 12.0), B.DEEP2)[hor:, :]
    far[240:242, :] = B.ring_phase(np.floor(XX / 7.0), LINES)[240:242, :]
    # UIQ2: 해 둘레 노을 워시 — orange_1(22) 한 색만(바깥 plum 은 마젠타 계열이라 쓰지 않는다). 하늘(바탕 링) 픽셀에만.
    skym = np.isin(far, B.DEEP2) & (YY < 236)
    B.wash(far, skym, 22, B.halo_density(CX, CY, 92, 175, 0.62, 1.1) * np.clip((124 - YY) / 28.0, 0, 1))
    sc.set("far", far.astype(np.uint8))
    sc.cycle("deep", "far", B.DEEP2, fps=2, dir=1, note="지평선 방사선 호흡(정숙 영역 포함)")
    sc.cycle("kaleido", "far", WARM, fps=2, dir=1, note="만화경 밴드(바깥으로 흐름)")
    sc.cycle("lines", "far", LINES, fps=6, dir=1, thin=True, note="가는 네온 링·지평선")
    sc.extra["wobble"] = {"layer": "far", "y0": 196, "y1": 236, "amp": 2, "period_s": 3.0, "ydiv": 5.0}

    # --- mid: 좌우 대칭 언덕 + 프랙탈 선인장
    mid = B.canvas(T)
    ridge2 = 226 - (9 * np.sin(dxs / 53.0 + 0.6) + 5 * np.sin(dxs / 19.0) + 0.02 * dxs)
    dune = (YY >= ridge2) & (YY < 240)
    mid[dune] = 2
    mid[dune & (XX > CX)] = 2
    lit = dune & (YY < ridge2 + 2)
    mid[lit] = 5
    # 모래 능선 음영(능선 아래쪽 어둡게)
    mid[dune & (YY >= ridge2 + 9)] = 1
    cols = dict(body=2, rim=5, shade=1)
    colsb = dict(body=2, rim=11, shade=1)
    S.saguaro(mid, 26, 240, 128, 6, colsb, depth=3)
    S.saguaro(mid, 614, 240, 122, 6, colsb, depth=3, arms=((0.5, 1, 0.36), (0.34, -1, 0.3)))
    S.saguaro(mid, 82, 236, 56, 3.5, cols, depth=2)
    S.saguaro(mid, 562, 236, 52, 3.5, cols, depth=2, arms=((0.5, 1, 0.36), (0.34, -1, 0.3)))
    for k in range(4):                                    # 지평선 위 작은 선인장(좌우 대칭 쌍)
        dx_ = 56 + k * 46 + int(rng.integers(-6, 6))
        for sgn in (-1, 1):
            by = int(226 - (9 * math.sin(dx_ / 53.0 + 0.6) + 5 * math.sin(dx_ / 19.0) + 0.02 * dx_)) + 2
            S.saguaro(mid, CX + sgn * dx_, by, 26, 2.2, cols, depth=1, arms=((0.55, -sgn, 0.4),))
    mid[240:, :] = T
    sc.set("mid", mid.astype(np.uint8))

    # --- near: 모래 바닥
    near = B.canvas(T)
    fy = 244
    floor = np.full((B.H, B.W), 2, dtype=np.uint8)
    floor[YY >= fy + 54] = 1
    for k in range(5):                                    # 모래 물결(좌우 대칭 호) — 아래로 갈수록 드물고 어둡게
        yk = fy + 14 + k * 22
        dd = np.abs(XX - CX)
        wave = yk + 5 * np.sin(dd / 29.0 + k) + 0.02 * dd
        ln = np.abs(YY - wave) < 0.6
        floor[ln & (floor == 2)] = 5
        floor[ln & (floor == 1)] = 2
    near[fy:, :] = floor[fy:, :]
    near[fy:fy + 2, :] = 5
    for i in range(60):                                   # 모래 반짝임
        x, y = int(rng.integers(6, B.W - 6)), int(rng.integers(34, 236))
        if abs(x - CX) < 110 and 130 < y < 236:
            continue
        near[y:y + 2, x:x + 2] = (22, 26, 11)[i % 3] if y < 140 else 22
        if i % 11 == 0 and y < 130:
            S.sparkle(near, x, y, 2, 25, 28)
    sc.set("near", near.astype(np.uint8))
    return sc


if __name__ == "__main__":
    m = build().write()
    print("act2", m["color_count"], m["colors"])
