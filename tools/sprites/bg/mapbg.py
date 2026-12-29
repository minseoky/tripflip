"""노드 맵 배경 4종(막별 톤) — far: 나선 은하 방사 밴드(DEEP 순환, 나선 팔을 따라 흐름) + 막 톤 성운 얼룩 + 별 /
mid: 세로 순환 타일(스크롤용, tile_y) 별·행성·소품(패럴랙스 0.25).  노드 아이콘(deep_purple 원)·연결선이 묻히지 않게 전체 저대비.
슬러그: map_act1 map_act2 map_act3 map_final.
"""
import math
import numpy as np
import bglib as B
import shapes as S
from bglib import XX, YY, T

TONES = {
    # slug: (성운 정적 색 2단[어두움, 밝음], 별 색들, 행성 램프, 소품 종류)
    # UIQ2: 1막만 보라 바탕(DEEP) + 보라 성운, 2막~최종은 인디고 2단 바탕(DEEP2) 위에 막 색 성운(neb_t = 정적 성운 문턱 낮음/높음)
    "map_act1": dict(neb=(5, 7), stars=(21, 31, 14), planet=(19, 20, 21), ring=7, kind="spore", seed=1101, deep=B.DEEP, neb_t=(0.95, 1.2)),
    "map_act2": dict(neb=(22, 23), stars=(25, 28, 31), planet=(22, 23, 24), ring=25, kind="flower", seed=1102, deep=B.DEEP2, neb_t=(0.68, 1.3)),
    "map_act3": dict(neb=(11, 12), stars=(14, 31, 17), planet=(11, 12, 13), ring=15, kind="shard", seed=1103, deep=B.DEEP2, neb_t=(0.68, 1.32)),
    "map_final": dict(neb=(29, 26), stars=(26, 31, 28), planet=(22, 26, 28), ring=26, kind="card", seed=1104, deep=B.DEEP2, neb_t=(0.75, 1.32)),
}


def planet(r, ramp, ring_col=None):
    n = 2 * r + 9
    a = np.full((n + 8, n + 24), T, dtype=np.uint8)
    cy, cx = a.shape[0] // 2, a.shape[1] // 2
    yy, xx = np.mgrid[0:a.shape[0], 0:a.shape[1]].astype(np.float32)
    if ring_col is not None:
        ell = ((xx - cx) / (r + 10)) ** 2 + ((yy - cy) / 4.0) ** 2
        ringm = (ell <= 1.0) & (ell > 0.55)
        a[ringm] = ring_col
    d = np.hypot(xx - cx, yy - cy)
    sph = d <= r
    dx, dy = (xx - cx) / r, (yy - cy) / r
    col = B.sphere_shade(None, dx, dy, [ramp[0], ramp[1], ramp[2]], edges=(0.25, 0.72))
    a[sph] = col[sph]
    if ring_col is not None:
        ell = ((xx - cx) / (r + 10)) ** 2 + ((yy - cy) / 4.0) ** 2
        front = (ell <= 1.0) & (ell > 0.55) & (yy > cy)
        a[front] = ring_col
    return a


def stamp_wrap(layer, spr, x, y):
    B.stamp(layer, spr, x, y)
    B.stamp(layer, spr, x, y - B.H)
    B.stamp(layer, spr, x, y + B.H)


def build(slug):
    t = TONES[slug]
    sc = B.Scene(slug, "노드 맵 배경 — " + slug)
    rng = np.random.default_rng(t["seed"])
    # ---- far: 나선 은하(2팔) DEEP 밴드, 팔을 따라 안→밖 흐름
    cx, cy = 340, 190
    r, th = B.polar(cx, cy)
    spiral = th / (2 * math.pi) * 12.0 + 5.2 * np.log(r + 60.0)
    warp = 0.9 * np.sin(XX / 63.0 + YY / 41.0) + 0.5 * np.sin(XX / 27.0 - YY / 33.0)
    far = B.ring_phase(np.floor(spiral + warp), t["deep"])
    # 막 톤 성운 얼룩(정적 2단) — 나선 팔 사이에 둥글게
    f1 = np.sin(XX / 71.0 + 1.3) * np.cos(YY / 53.0 - 0.7) + 0.5 * np.sin((XX + YY) / 37.0)
    neb_lo, neb_hi = t["neb"]
    far[(f1 > t["neb_t"][0])] = neb_lo
    far[(f1 > t["neb_t"][1])] = neb_hi
    # 별
    sm = np.ones((B.H, B.W), dtype=bool)
    sm[:28, :] = False
    for i, (x, y) in enumerate(B.star_points(rng, 120, sm, 14)):
        if i % 9 == 0:
            S.sparkle(far, x, y, 2, t["stars"][0], t["stars"][1])
        else:
            far[y, x] = t["stars"][i % 3]
    sc.set("far", far.astype(np.uint8))
    sc.cycle("deep", "far", t["deep"], fps=2, dir=1, note="나선 팔을 따라 흐르는 어두운 호흡 밴드")
    sc.extra["wobble"] = None

    # ---- mid: 세로 순환 타일(스크롤 가능) — 별 가루 + 행성 + 소품
    mid = B.canvas(T)
    for i in range(60):
        x, y = int(rng.integers(4, B.W - 4)), int(rng.integers(0, B.H))
        mid[y, x] = t["stars"][i % 3]
        if i % 7 == 0:
            mid[(y + 1) % B.H, x] = t["stars"][i % 3]
    pl = planet(11, t["planet"], t["ring"])
    stamp_wrap(mid, pl, 54, 70)
    stamp_wrap(mid, planet(7, t["planet"], None), 590, 250)
    stamp_wrap(mid, planet(5, t["planet"], None), 40, 280)
    kind = t["kind"]
    for i in range(9):
        x, y = int(rng.integers(20, B.W - 20)), int(rng.integers(0, B.H))
        if abs(x - 320) < 90 and i % 2:
            continue
        if kind == "spore":
            S.mushroom(mid, x, y + 14, 14, 7, 6, 3, dict(body=3, shade=2, hi=4, under=1, stem=2, stem_sh=1, spot=7, rim=19),
                       spots=[(-3, -3, 1, 1)])
        elif kind == "flower":
            for k in range(6):
                ang = k * math.pi / 3
                mid[int(y + 4 * math.sin(ang)), int(x + 4 * math.cos(ang))] = 24
            mid[y, x] = 27
        elif kind == "shard":
            for dy_ in range(-3, 4):
                wdt = 3 - abs(dy_)
                mid[(y + dy_) % B.H, x - wdt:x + wdt + 1] = (12, 16, 9)[i % 3]
        else:
            spr = np.full((9, 7), 6, dtype=np.uint8)
            spr[1:8, 1:6] = 31
            spr[3:6, 2:5] = (9, 20)[i % 2]
            stamp_wrap(mid, spr, x, y)
    # 눈 몇 개(서리얼 소품)
    for (ex, ey) in ((580, 120), (88, 196)):
        tmp = B.canvas(T)
        S.eye(tmp, ex, ey, 13, 7, iris=t["planet"][1], pupil=6, white=31, edge=6)
        m = tmp != T
        mid[m] = tmp[m]
    sc.set("mid", mid.astype(np.uint8))
    sc.parallax["mid"] = 0.25
    sc.extra["tile_y"] = {"layer": "mid", "period": B.H, "note": "맵 스크롤 시 세로로 순환(시작/끝이 이어짐)"}
    sc.extra["scroll"] = "far 고정, mid 는 맵 스크롤의 0.25배(정수 px, mod 360)"
    return sc


def build_all():
    out = {}
    for slug in TONES:
        sc = build(slug)
        m = sc.write()
        out[slug] = m
        print(slug, m["color_count"], m["colors"])
    return out


if __name__ == "__main__":
    import sys
    if sys.argv[1:]:
        for s in sys.argv[1:]:
            m = build(s).write()
            print(s, m["color_count"], m["colors"])
    else:
        build_all()
