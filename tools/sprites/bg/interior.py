"""실내 배경 2종 — booth(상점·이벤트: 문어 딜러 부스) / lounge(휴식: 별창이 있는 아늑한 방).
far: 벽지(DEEP 세로 줄무늬 가로 흐름) + 어닝·전구·선반·네온 문어 간판 / mid: 선반 소품·떠다니는 먼지 / near: 카운터와 촉수.
UI 가 올라가는 중앙(x 150~490, y 40~300)은 저대비 벽지만 둔다.
"""
import math
import numpy as np
import bglib as B
import shapes as S
from bglib import XX, YY, T

LINES = [13, 17, 27]           # 네온 선·전구(ΔL ≤ 2)
WINDOW = [11, 29, 22]          # UIQ2: 포트홀 은하 = cyan_1·mauve_1·orange_1(ΔL ≤ 5.5)


def awning(far, rng):
    """상단 어닝: 40px 패널 교대 + 스캘럽 아랫단 + 전구 체이스."""
    panel = (XX // 40).astype(np.int64) % 2
    edge = 34 + 9 * np.abs(np.sin((XX % 40) / 40.0 * math.pi))
    m = YY < edge
    far[m] = np.where(panel[m] == 0, 8, 19)
    # 패널 명암(오른쪽 1/3 어둡게, 왼쪽 1px 하이라이트)
    xm = (XX % 40)
    far[m & (xm >= 27)] = np.where(panel[m & (xm >= 27)] == 0, 7, 4)
    far[:4, :] = 4
    far[4:5, :] = 20 if False else far[4:5, :]
    # 아랫단 그림자 선(벽에 드리운)
    sh = (YY >= edge) & (YY < edge + 3)
    far[sh] = 6
    # 전구: 스캘럽 따라 2×2
    for x in range(6, B.W, 10):
        y = int(34 + 9 * abs(math.sin((x % 40) / 40.0 * math.pi))) - 1
        far[y:y + 2, x:x + 2] = LINES[(x // 10) % 3]


def shelf_with_jars(far, x0, y_plank, n, rng):
    far[y_plank:y_plank + 4, x0:x0 + n * 30 + 6] = 5
    far[y_plank:y_plank + 1, x0:x0 + n * 30 + 6] = 22
    far[y_plank + 4:y_plank + 6, x0:x0 + n * 30 + 6] = 6
    cand = (12, 16, 26, 23)
    for k in range(n):
        jx, jy = x0 + 6 + k * 30, y_plank - 24
        far[jy + 3:jy + 24, jx:jx + 20] = 3
        far[jy + 3:jy + 24, jx:jx + 1] = 4
        far[jy:jy + 3, jx + 3:jx + 17] = 26
        far[jy + 3:jy + 4, jx + 2:jx + 18] = 22
        for q in range(5):
            cx_, cy_ = jx + 4 + (q * 5) % 13 + int(rng.integers(0, 2)), jy + 8 + (q * 7) % 13
            col = cand[(k + q) % 4]
            far[cy_:cy_ + 3, cx_:cx_ + 3] = col
            far[cy_:cy_ + 1, cx_:cx_ + 1] = 25


def octo_sign(far, cx, cy):
    """네온 문어 간판: 둥근 머리 + 큰 눈 둘 + 바깥으로 말리는 다리 6갈래 — 선은 LINES 체이스."""
    pts = []
    for t in np.linspace(math.pi * 0.92, math.pi * 2.08, 90):
        pts.append((cx + 24 * math.cos(t), cy + 6 + 28 * math.sin(t)))
    # 머리 아랫단 양옆 연결
    for sgn in (-1, 1):
        for t in np.linspace(0, 1, 12):
            pts.append((cx + sgn * (24 - 2 * t), cy + 6 + 28 * 0.0 + 4 * t))
    for e in (-9, 9):
        for t in np.linspace(0, 2 * math.pi, 30):
            pts.append((cx + e + 5.2 * math.cos(t), cy + 2 + 5.2 * math.sin(t)))
        pts.append((cx + e + 1, cy + 3)); pts.append((cx + e + 2, cy + 3))
    # 다리: 아래로 내려가 바깥쪽으로 말림
    for k, sgn in enumerate((-1, -1, -1, 1, 1, 1)):
        j = k % 3
        x0 = cx + sgn * (6 + j * 8)
        y0 = cy + 10
        L = 22 + j * 6
        for t in np.linspace(0, 1, 40):
            pts.append((x0 + sgn * (4 * math.sin(t * math.pi) + j * 5 * t), y0 + L * t))
        ex, ey = x0 + sgn * (j * 5), y0 + L
        cr = 5 + (2 - j)
        for t in np.linspace(0, 1, 34):
            ang = math.pi / 2 + sgn * (0 + t * 2.0 * math.pi * 0.95) * -1
            rad = cr * (1 - 0.65 * t)
            pts.append((ex + sgn * cr * 0.0 + rad * math.cos(ang) * sgn * -1 + sgn * cr, ey + rad * math.sin(ang) - cr + 0))
    for i, (x, y) in enumerate(pts):
        xi, yi = int(round(x)), int(round(y))
        if 0 <= xi < B.W and 0 <= yi < B.H:
            far[yi, xi] = LINES[(xi // 4 + yi // 4) % 3]


def wallpaper(rng, cx=322, ring=None):
    ph = np.floor((XX + 5 * np.sin(YY / 31.0)) / 26.0)
    return B.ring_phase(ph, ring or B.DEEP)


def booth():
    sc = B.Scene("booth", "상점·이벤트 실내 — 문어 딜러 부스")
    rng = np.random.default_rng(1201)
    far = wallpaper(rng)
    # 벽지 문양: 별 모양 점(저대비 정적 4)
    for gy in range(60, 236, 44):
        for gx in range(13 + (gy // 44 % 2) * 26, B.W, 52):
            tmp = B.canvas(T)
            S.star5(tmp, gx, gy, 4, 4)
            far[tmp != T] = 4
    awning(far, rng)
    # 펜던트 램프(좌우): 줄 + 원뿔 갓 + 전구, 은은한 정적 후광 + 가는 네온 링 2개
    for lx in (64, 576):
        far[44:72, lx:lx + 1] = 6
        d = np.hypot(XX - lx, YY - 92)
        halo = (d < 40) & (YY > 42) & np.isin(far, B.DEEP)
        far[halo] = 5
        far[(d < 24) & np.isin(far, B.DEEP + [5])] = 22
        shade = (((XX - lx) / 15.0) ** 2 + ((YY - 88) / 15.0) ** 2 <= 1) & (YY <= 88)
        far[shade] = 24
        far[shade & (XX > lx + 4)] = 22
        far[shade & (XX < lx - 5) & (YY < 82)] = 25
        far[88:90, lx - 16:lx + 17] = 25
        far[90:91, lx - 16:lx + 17] = 22
        far[91:96, lx - 2:lx + 3] = 25
        for rad in (34, 42):
            lm = np.abs(d - rad) < 0.55
            far[lm & (YY > 44)] = B.ring_phase(np.floor((np.arctan2(YY - 92, XX - lx) + math.pi) / (2 * math.pi) * 40), LINES)[lm & (YY > 44)]
    shelf_with_jars(far, 16, 170, 3, rng)
    shelf_with_jars(far, 16, 226, 3, rng)
    octo_sign(far, 576, 164)
    sc.set("far", far.astype(np.uint8))
    sc.cycle("deep", "far", B.DEEP, fps=2, dir=1, note="벽지 줄무늬 호흡(가로로 흐름)")
    sc.cycle("neon", "far", LINES, fps=6, dir=1, thin=True, note="어닝 전구·램프 링·문어 네온 간판")
    sc.extra["wobble"] = None

    # ---- mid: 떠다니는 먼지(반짝임) + 천장에서 늘어진 촉수 한 줄(좌상단)
    mid = B.canvas(T)
    for i in range(40):
        x, y = int(rng.integers(4, B.W - 4)), int(rng.integers(46, 300))
        if 130 < x < 500 and 60 < y < 290:
            continue
        mid[y:y + 2, x:x + 2] = (19, 21, 4)[i % 3]
    sc.set("mid", mid.astype(np.uint8))

    # ---- near: 카운터 + 촉수
    near = B.canvas(T)
    cy0 = 270
    near[cy0:cy0 + 2, :] = 26
    near[cy0 + 2:cy0 + 4, :] = 22
    near[cy0 + 4:cy0 + 16, :] = 5
    near[cy0 + 16:cy0 + 18, :] = 6
    front = np.full((B.H, B.W), 3, dtype=np.uint8)
    for k in range(0, B.W, 48):                               # 아치 패널
        pan = (np.abs(XX - (k + 24)) < 19) & (YY > cy0 + 26) & (YY < B.H)
        pan &= (YY > cy0 + 26 + 14 * (1 - np.sqrt(np.clip(1 - ((XX - (k + 24)) / 19.0) ** 2, 0, 1))))
        front[pan] = 2
        front[pan & (XX < k + 8)] = 3
    near[cy0 + 18:, :] = front[cy0 + 18:, :]
    for x in range(8, B.W, 24):
        near[cy0 + 20:cy0 + 22, x:x + 2] = 26
    near[B.H - 20:, :] = 1
    cols = dict(body=8, shade=7, hi=9, sucker=10)
    def curl(x0, y0, sgn, height, sway, curl_r):
        """바닥에서 S 자로 올라와 끝이 안쪽으로 말리는 촉수 경로."""
        path = []
        n1, n2 = 70, 60
        for t in np.linspace(0, 1, n1):
            path.append((x0 + sgn * sway * math.sin(t * math.pi * 1.1), y0 - t * height))
        px, py = path[-1]
        # 마지막 진행 방향과 안쪽 법선
        dx, dy = px - path[-3][0], py - path[-3][1]
        ln = math.hypot(dx, dy)
        dx, dy = dx / ln, dy / ln
        nx, ny = -sgn * abs(dy) if False else -sgn * 1.0, 0.0
        cxc, cyc = px - sgn * curl_r, py
        a0 = math.atan2(py - cyc, px - cxc)
        for u in np.linspace(0, 1, n2):
            ang = a0 - sgn * u * 2.3 * math.pi
            rad = curl_r * (1 - 0.82 * u)
            path.append((cxc + rad * math.cos(ang), cyc + rad * math.sin(ang)))
        return path
    S.tentacle(near, curl(18, 372, 1, 150, 34, 26), 12, 2.5, cols)
    S.tentacle(near, curl(92, 380, 1, 96, 22, 17), 8, 2.2, cols)
    S.tentacle(near, curl(622, 372, -1, 150, 34, 26), 12, 2.5, cols)
    S.tentacle(near, curl(548, 380, -1, 96, 22, 17), 8, 2.2, cols)
    sc.set("near", near.astype(np.uint8))
    return sc


def lounge():
    sc = B.Scene("lounge", "휴식 실내 — 별창이 있는 방")
    rng = np.random.default_rng(1202)
    far = wallpaper(rng, ring=B.DEEP2)                       # UIQ2: 허브·휴식 벽지 = 인디고 2단(보라 제거)
    # 원형 창(포트홀): 중앙 상단 — 안은 나선 은하(DEEP 흐름은 벽지와 같은 그룹이라 창 안은 정적 MIDH 사용 안 함)
    wx, wy, wr = 108, 134, 58
    d = np.hypot(XX - wx, YY - wy)
    r, th = d, np.arctan2(YY - wy, XX - wx)
    sp = th / (2 * math.pi) * 12.0 + 5.2 * np.log(r + 30.0)
    far[d < wr] = B.ring_phase(np.floor(sp), WINDOW)[d < wr]      # 어두운 색상환(마젠타·브릭·회보라) 순환 — 창 안
    # 창 안 별
    sm = d < wr - 4
    for i, (x, y) in enumerate(B.star_points(rng, 30, sm, 9)):
        far[y, x] = 31
    far[(d >= wr) & (d < wr + 6)] = 26
    far[(d >= wr + 3) & (d < wr + 6)] = 22
    far[(d >= wr + 6) & (d < wr + 8)] = 6
    far[(d >= wr - 3) & (d < wr) & (XX > wx) & (YY > wy)] = 2
    # 창틀 십자살
    far[(np.abs(XX - wx) < 1.5) & (d < wr)] = 26
    far[(np.abs(YY - wy) < 1.5) & (d < wr)] = 26
    # 별 가랜드(상단): 줄 + 별 전구 체이스
    for x in range(0, B.W):
        y = int(40 + 9 * math.sin(x / 640.0 * 2 * math.pi * 2.5 + 0.4))
        far[y, x] = 6
    for k in range(18):
        x = 18 + k * 36
        y = int(40 + 9 * math.sin(x / 640.0 * 2 * math.pi * 2.5 + 0.4)) + 3
        S.star5(far, x, y + 3, 4, LINES[k % 3], None)
    # 오른쪽 벽: 눈알 벽시계 + 사탕 선반
    S.eye(far, 552, 84, 44, 26, iris=13, pupil=6, white=31, edge=6)
    far[(np.hypot(XX - 574, YY - 97) < 3)] = 6
    shelf_with_jars(far, 520, 214, 3, rng)
    # 바닥: 러그(동심 타원 밴드, DEEP 흐름) — 벽과 같은 그룹
    floor_y = 236
    ell = ((XX - 322) / 250.0) ** 2 + ((YY - 306) / 46.0) ** 2
    rug = np.floor(ell * 7.0)
    far[floor_y:, :] = B.ring_phase(np.floor((XX + 3 * np.sin(YY / 17.0)) / 26.0), B.DEEP2)[floor_y:, :]
    rm = (ell <= 1.0) & (YY >= floor_y)
    far[rm] = B.ring_phase(rug.astype(np.int64), B.DEEP2)[rm]
    far[rm & (ell > 0.93)] = 29
    far[240:242, :] = B.ring_phase(np.floor(XX / 7.0), LINES)[240:242, :]
    sc.set("far", far.astype(np.uint8))
    sc.cycle("deep", "far", B.DEEP2, fps=2, dir=1, note="벽지·러그 호흡")
    sc.cycle("window", "far", WINDOW, fps=2, dir=1, note="포트홀 안 은하(어두운 색상환 ΔL ≤ 8)")
    sc.cycle("neon", "far", LINES, fps=6, dir=1, thin=True, note="가랜드 별 전구·바닥선")
    sc.extra["wobble"] = None

    # ---- mid: 버섯 램프 2 (좌우 가장자리, 낮은 대비)
    mid = B.canvas(T)
    # UIQ2: 버섯 램프 = 왼쪽 lime, 오른쪽 cyan(허브 보조색)
    cm = dict(body=15, shade=2, hi=16, under=1, stem=2, stem_sh=1, spot=17, rim=16)
    cm2 = dict(body=11, shade=2, hi=12, under=1, stem=2, stem_sh=1, spot=13, rim=12)
    S.mushroom(mid, 18, 240, 56, 28, 78, 12, cm, drips=[(-18, 12, 4), (10, 16, 4)], spots=[(-14, -10, 4, 2), (8, -14, 4, 2)])
    S.mushroom(mid, 624, 240, 48, 24, 70, 11, cm2, drips=[(-14, 14, 4), (12, 10, 4)], spots=[(-10, -10, 4, 2), (10, -12, 3, 2)], flip=True)
    mid[240:, :] = T
    sc.set("mid", mid.astype(np.uint8))

    # ---- near: 푹신한 쿠션 2개(좌우 하단)
    near = B.canvas(T)
    for (px, py, rx, ry, c1, c2, c3) in ((70, 346, 70, 24, 29, 6, 30), (574, 348, 66, 22, 11, 2, 12)):
        e = ((XX - px) / rx) ** 2 + ((YY - py) / ry) ** 2
        near[e <= 1.0] = 6
        near[e <= 0.9] = c1
        near[(e <= 0.9) & ((YY - py) > ry * 0.2) & ((XX - px) > 0)] = c2
        near[(e <= 0.3) & (XX < px) & (YY < py)] = c3
    sc.set("near", near.astype(np.uint8))
    return sc


if __name__ == "__main__":
    import sys
    which = sys.argv[1:] or ["booth", "lounge"]
    for w in which:
        m = (booth() if w == "booth" else lounge()).write()
        print(w, m["color_count"], m["colors"])
