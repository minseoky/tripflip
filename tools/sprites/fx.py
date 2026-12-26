"""이펙트 시트(ART_BIBLE §9.3) + 숫자 폰트. 모두 투명 배경·trip32 팔레트·알파 0/255, 프레임 가로 나열(간격 0).
정본 스크립트: python3 tools/sprites/fx.py  → assets/fx/*.png + .json
"""
import os, sys, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from draw import *  # noqa

RAINBOW = [9, 24, 27, 17, 13, 20]
FX = {}  # id -> dict(frames=[RGBA], ticks=n)


def fx(id_, ticks=2, loop=False):
    def deco(f):
        FX[id_] = (f, ticks, loop)
        return f
    return deco


def blank(n):
    return Canvas(n, outline=None)


def put_pts(c, plist, color):
    for x, y in plist:
        c.dot(int(round(x)), int(round(y)), color)


def pol(cx, cy, r, deg):
    return cx + r * math.cos(math.radians(deg)), cy + r * math.sin(math.radians(deg))


# ---------------------------------------------------------------- fx_spark 8×8×6
@fx('fx_spark', 2)
def fx_spark():
    fr = []
    spec = [
        (0, 0, False),
        (1, 1, False),
        (3, 2, True),
        (2, 1, True),
        (1, 0, False),
        (0, 0, False),
    ]
    for k, (arm, thick, diag) in enumerate(spec):
        c = blank(8)
        if k == 0:
            c.fill(rect(3, 3, 4, 4), 27)
        elif k == 5:
            c.dots([(0, 3, 28), (7, 4, 28), (3, 0, 28), (4, 7, 28)])
        elif k == 4:
            c.dots([(1, 1, 27), (6, 1, 27), (1, 6, 27), (6, 6, 27), (3, 3, 28), (4, 4, 28)])
        else:
            L = {1: 2, 2: 3, 3: 4}[arm] if arm in (1, 2, 3) else 2
            c.fill(rect(4 - L, 3, 3 + L, 4), 27)
            c.fill(rect(3, 4 - L, 4, 3 + L), 27)
            c.fill(rect(3, 3, 4, 4), 28)
            c.fill(rect(2, 3, 5, 4) | rect(3, 2, 4, 5), 28)
            if k == 2:
                c.fill(rect(3, 3, 4, 4), 31)
            if diag:
                c.dots([(1, 1, 27), (6, 1, 27), (1, 6, 27), (6, 6, 27)])
        fr.append(c.finish(outline=False))
    return fr


# ---------------------------------------------------------------- fx_impact 24×24×5
@fx('fx_impact', 2)
def fx_impact():
    fr = []
    for k, (R, r, col_o, col_i, core) in enumerate([(5, 2.2, 27, 28, 31), (9, 3.5, 24, 27, 28), (11.5, 4.5, 24, 27, 31),
                                                  (11.5, 6.5, 23, 24, None), (None, None, None, None, None)]):
        c = blank(24)
        if R:
            m = star(11.5, 11.5, R, r, 8, rot=-90)
            c.fill(m, col_o)
            c.fill(star(11.5, 11.5, R * 0.62, r * 0.7, 8, rot=-90), col_i)
            if core:
                c.fill(disc(11.5, 11.5, 1.6), core)
            if k == 3:
                hole = star(11.5, 11.5, R * 0.7, r * 0.55, 8, rot=-90)
                c.a[hole] = -1
        else:
            for a in range(0, 360, 45):
                x, y = pol(11.5, 11.5, 10.5, a + 22.5)
                x2, y2 = pol(11.5, 11.5, 8.5, a + 22.5)
                c.dot(int(round(x)), int(round(y)), 24)
                c.dot(int(round(x2)), int(round(y2)), 23)
        fr.append(c.finish(outline=False))
    return fr


# ---------------------------------------------------------------- fx_ring 48×48×6
@fx('fx_ring', 3)
def fx_ring():
    fr = []
    radii = [6, 11, 15.5, 19, 21.5, 23]
    yy, xx = np.mgrid[0:48, 0:48]
    ang = np.degrees(np.arctan2(yy - 23.5, xx - 23.5)) % 360
    for k, r in enumerate(radii):
        c = blank(48)
        m = ring(23.5, 23.5, r + 0.5, r - 0.5)
        if k >= 4:
            m = m & ((ang // (30 if k == 4 else 18)).astype(int) % 2 == 0)
        c.fill(m, 13)
        if k in (1, 2):
            c.fill(ring(23.5, 23.5, r - 0.5, r - 1.5) & (ang % 20 < 8), 14)
        fr.append(c.finish(outline=False))
    return fr


# ---------------------------------------------------------------- fx_shockwave 96×96×8
@fx('fx_shockwave', 2)
def fx_shockwave():
    fr = []
    for k in range(8):
        r = 6 + k * 5.6
        c = blank(96)
        outer = ring(47.5, 47.5, r + 1.5, r - 0.5)
        inner = ring(47.5, 47.5, r - 2.5, r - 3.5) if r > 8 else np.zeros((96, 96), bool)
        if k >= 3:
            yy, xx = np.mgrid[0:96, 0:96]
            ang = (np.degrees(np.arctan2(yy - 47.5, xx - 47.5)) + 360 + k * 13) % 360
            seg = 24 - (k - 3) * 3
            keep = (ang % 40) < (40 - (k - 2) * 5)
            outer = outer & keep
            inner = inner & keep
        c.fill(inner, 23)
        c.fill(outer, 24)
        if k < 3:
            c.fill(ring(47.5, 47.5, r + 0.5, r - 0.5) & (np.indices((96, 96)).sum(0) % 3 == 0), 27)
        fr.append(c.finish(outline=False))
    return fr


# ---------------------------------------------------------------- fx_burst_kaleido 96×96×8
@fx('fx_burst_kaleido', 3)
def fx_burst_kaleido():
    fr = []
    yy, xx = np.mgrid[0:96, 0:96]
    dx, dy = xx - 47.5, yy - 47.5
    rr = np.sqrt(dx * dx + dy * dy)
    th = np.degrees(np.arctan2(dy, dx)) % 360
    for k in range(8):
        c = blank(96)
        R = 8 + k * 5.8
        rot = k * 7.5
        phi = (th + rot) % 60
        phi = np.minimum(phi, 60 - phi)  # 거울 대칭(0~30°)
        # 꽃잎: 반지름에 따라 폭이 변하는 쐐기
        width = 3 + 12 * np.sin(np.pi * np.clip(rr / max(R, 1), 0, 1)) ** 0.8
        petal = (phi <= width) & (rr <= R) & (rr >= max(0, R - 30 - k * 2))
        band = ((rr / 5.0 + k * 1.0).astype(int)) % 6
        col = np.array(RAINBOW)[band]
        sel = petal & (rr >= 3)
        a = c.a
        a[sel] = col[sel]
        # 안쪽 창: 대칭 구멍으로 만화경 느낌
        hole = (phi <= 6) & (rr > 10) & (rr < R - 6) & (((rr / 4).astype(int)) % 2 == 0)
        a[hole & sel] = 31 if k < 5 else 27
        if k >= 5:
            ring_only = sel & (rr < R - 8 - (k - 5) * 3)
            a[ring_only] = -1
        if k < 6:
            a[rr <= 3.5 - (k > 3) * 2] = 31
        fr.append(c.finish(outline=False))
    return fr


# ---------------------------------------------------------------- fx_glitch_shards 48×48×6
@fx('fx_glitch_shards', 2)
def fx_glitch_shards():
    rng = random.Random(77)
    shards = []
    for i in range(16):
        ang = rng.uniform(0, 360)
        sp = rng.uniform(1.2, 3.0)
        w, h = rng.choice([(6, 2), (4, 3), (8, 2), (3, 5), (5, 4), (2, 6)])
        shards.append((ang, sp, w, h, rng.choice([9, 13, 13, 9, 31, 20]), rng.randint(0, 2)))
    fr = []
    for k in range(6):
        c = blank(48)
        for ang, sp, w, h, col, dl in shards:
            t = k + dl * 0.5
            x, y = pol(23.5, 23.5, 2 + sp * t * 1.4, ang)
            ww, hh = w, h
            if k >= 4:
                ww, hh = max(1, w // 2), max(1, h // 2)
            x0, y0 = int(round(x - ww / 2)), int(round(y - hh / 2))
            if k == 5 and (int(ang) % 2):
                continue
            c.fill(rect(x0 + 1, y0, x0 + ww, y0 + hh - 1), 9 if col == 13 else 13)
            c.fill(rect(x0, y0, x0 + ww - 1, y0 + hh - 1), col)
        fr.append(c.finish(outline=False))
    return fr


# ---------------------------------------------------------------- fx_badtrip 96×96×8
@fx('fx_badtrip', 3)
def fx_badtrip():
    rng = random.Random(1234)
    rays = []
    for i in range(12):
        base = i * 30 + rng.uniform(-8, 8)
        jit = [rng.uniform(-16, 16) for _ in range(8)]
        rays.append((base, jit, rng.uniform(36, 46)))
    fr = []
    for k in range(8):
        c = blank(96)
        core_r = [6, 12, 18, 22, 18, 12, 7, 3][k]
        for base, jit, length in rays:
            reach = length * min(1.0, (k + 1) / 4.0)
            if k >= 5:
                reach = length * (1.0 - (k - 5) * 0.1)
            p = (47.5, 47.5)
            for s in range(8):
                d1 = reach * (s + 1) / 8
                ang = base + jit[s]
                q = pol(47.5, 47.5, d1, ang)
                if d1 < core_r * 0.7:
                    p = q
                    continue
                wd = 3 if s < 3 else 2 if s < 6 else 1
                col = 9 if (s < 2 and k < 4) else 20 if s < 4 else 19 if s < 6 else 4
                if k >= 5:
                    col = 19 if s < 4 else 4
                m = line((int(round(p[0])), int(round(p[1]))), (int(round(q[0])), int(round(q[1]))), wd)
                if k >= 6 and s % 2 == 1:
                    m = m & False
                c.fill(m, col)
                p = q
        cm = star(47.5, 47.5, core_r * 1.3, core_r * 0.78, 9, rot=-90 + k * 9)
        c.fill(cm, 8)
        c.fill(cm & ~shift(cm, 2, 2), 9)
        c.fill(cm & ~shift(cm, -2, -2), 7)
        if core_r > 10:
            c.fill(disc(47.5, 47.5, core_r * 0.42), 5)
            c.fill(disc(46.5, 46.5, core_r * 0.2), 7)
        if 1 <= k <= 5:
            for i in range(10):
                a = i * 36 + k * 11
                q = pol(47.5, 47.5, core_r + 6 + k * 3 + (i % 3) * 3, a)
                c.fill(rect(int(q[0]), int(q[1]), int(q[0]) + 1, int(q[1]) + 1), 9 if i % 2 else 20)
        fr.append(c.finish(outline=False))
    return fr


def _flame(c, x, y, h, cols, sway):
    for j in range(h):
        w = max(1, int(round(4.2 * (1 - j / h) ** 0.7)))
        ox = int(round(math.sin(sway + j * 0.55) * (j / h) * 1.6))
        row_y = y - j
        x0 = x + ox - w // 2
        c.fill(rect(x0, row_y, x0 + w - 1, row_y), cols[0] if j < h * 0.75 else cols[1])
        if w >= 3 and j < h * 0.6:
            c.dot(x + ox, row_y, cols[-1])
    if h > 3:
        c.dot(x + int(round(math.sin(sway + h * 0.55) * 1.6)), y - h, cols[1])


def _aura(tier):
    n_w = [8, 12, 16][tier]
    rx, ry = [(22, 25), (24, 27), (25, 28)][tier]
    pal = [([8, 9, 10], 8), ([9, 20, 10], 9), ([9, 24, 28], 10)][tier]
    fr = []
    for k in range(6):
        c = blank(64)
        order = []
        for i in range(n_w):
            a = 360.0 / n_w * (i + k / 6.0)
            x = 31.5 + rx * math.cos(math.radians(a))
            y = 41 + ry * math.sin(math.radians(a)) * 0.72
            order.append((y, i, a, x))
        for y, i, a, x in sorted(order):
            h = [6, 8, 10][tier] + ((i * 5 + k) % 4) + [0, 1, 2][tier]
            if tier == 1:
                cols = [9, 20, 10] if i % 2 else [20, 21, 10]
            elif tier == 2:
                cols = [24, 27, 28] if i % 2 else [9, 10, 28]
            else:
                cols = [8, 9, 10]
            _flame(c, int(round(x)), int(round(y)), h, cols, k * 1.05 + i)
        if tier == 2:
            for i in range(12):
                a = i * 30 + k * 12
                x, y = pol(31.5, 34, 27 + (i % 3) * 2, a)
                c.dot(int(round(x)), int(round(y - 4 - (i + k) % 5)), 28 if i % 2 else 27)
        fr.append(c.finish(outline=False))
    return fr


# ---------------------------------------------------------------- fx_aura_trip1..3 64×64×6 (루프)
FX['fx_aura_trip1'] = (lambda: _aura(0), 5, True)
FX['fx_aura_trip2'] = (lambda: _aura(1), 5, True)
FX['fx_aura_trip3'] = (lambda: _aura(2), 4, True)


# ---------------------------------------------------------------- fx_guard 48×48×6 (방어 막 팽창)
@fx('fx_guard', 3)
def fx_guard():
    fr = []
    for k in range(6):
        c = blank(48)
        r = [5, 10, 15, 19, 21, 22][k]
        hexm = poly([pol(23.5, 23.5, r, 90 + 60 * i) for i in range(6)])
        edge = hexm & ~shift(hexm, 1, 1) | hexm & ~shift(hexm, -1, -1)
        outline = hexm & ~poly([pol(23.5, 23.5, r - 2, 90 + 60 * i) for i in range(6)]) if r > 4 else hexm
        if k < 4:
            c.fill(outline, 13)
            c.fill(outline & ~shift(hexm, 1, 1), 14)
            if r > 8:
                inner = poly([pol(23.5, 23.5, r - 5, 90 + 60 * i) for i in range(6)]) & ~poly([pol(23.5, 23.5, r - 6, 90 + 60 * i) for i in range(6)])
                c.fill(inner, 12)
        else:
            yy, xx = np.mgrid[0:48, 0:48]
            dash = ((xx + yy) % 4 < 2)
            c.fill(outline & dash, 13 if k == 4 else 12)
            if k == 5:
                for i in range(6):
                    x, y = pol(23.5, 23.5, r + 1, 90 + 60 * i)
                    c.dot(int(round(x)), int(round(y)), 14)
        fr.append(c.finish(outline=False))
    return fr


# ---------------------------------------------------------------- fx_heal 32×32×6 (회복 반짝)
@fx('fx_heal', 3)
def fx_heal():
    fr = []
    # (x, 시작 y, 지연 프레임)
    crosses = [(8, 24, 0), (24, 22, 1), (16, 26, 2), (5, 14, 2), (27, 12, 3)]
    for k in range(6):
        c = blank(32)
        for x, y0, dl in crosses:
            t = k - dl
            if t < 0 or t > 3:
                continue
            y = y0 - t * 4
            if t == 0:
                c.dots([(x, y, 18), (x - 1, y, 17), (x + 1, y, 17), (x, y - 1, 17), (x, y + 1, 17)])
            elif t == 1:
                c.fill(rect(x - 2, y, x + 2, y), 17)
                c.fill(rect(x, y - 2, x, y + 2), 17)
                c.fill(rect(x - 1, y - 1, x + 1, y + 1) & (rect(x, y, x, y) | rect(x - 1, y, x + 1, y) | rect(x, y - 1, x, y + 1)), 18)
            elif t == 2:
                c.dots([(x, y, 17), (x - 1, y, 16), (x + 1, y, 16), (x, y - 1, 16), (x, y + 1, 16)])
            else:
                c.dot(x, y, 16)
        # 중앙 큰 +
        if 0 <= k <= 4:
            cy = 16 - k * 2
            arm = [3, 5, 5, 4, 2][k]
            col = 17 if k < 3 else 16
            c.fill(rect(16 - arm, cy, 16 + arm - 1, cy + 1), col)
            c.fill(rect(15, cy - arm + 1, 16, cy + arm), col)
            if k < 3:
                c.fill(rect(15, cy, 16, cy + 1), 18)
        fr.append(c.finish(outline=False))
    return fr


# ---------------------------------------------------------------- fx_portal 48×48×8 (소환 포털)
@fx('fx_portal', 3)
def fx_portal():
    fr = []
    yy, xx = np.mgrid[0:48, 0:48]
    for k in range(8):
        c = blank(48)
        grow = [0.25, 0.55, 0.85, 1.0, 1.0, 1.0, 1.0, 1.0][k]
        rx, ry = 22 * grow, 11 * grow
        dx, dy = (xx - 23.5) / max(rx, 0.1), (yy - 27) / max(ry, 0.1)
        rho = np.sqrt(dx * dx + dy * dy)
        inside = rho <= 1.0
        th = np.degrees(np.arctan2(dy, dx)) % 360
        phase = max(0, k - 3) * 36
        arm = ((th + phase + rho * 130) % 180) < 60
        a = c.a
        a[inside] = 2
        a[inside & (rho > 0.55)] = 3
        a[inside & arm & (rho > 0.25)] = 19
        a[inside & arm & (rho > 0.6)] = 20
        a[inside & (rho < 0.3)] = 0
        rimm = inside & (rho > 0.82)
        a[rimm] = 13
        a[inside & (rho > 0.93)] = 14
        a[inside & (rho > 0.82) & (((th + phase * 2) % 40) < 14)] = 20
        # 가장자리 스파크
        if k >= 2:
            c.dots([(int(23.5 + (rx + 1) * math.cos(math.radians(a_ + phase))), int(27 + (ry + 1) * math.sin(math.radians(a_ + phase))), 28) for a_ in (20, 140, 260)])
        fr.append(c.finish(outline=False))
    return fr


# ---------------------------------------------------------------- fx_coin_trail 16×16×4
@fx('fx_coin_trail', 1)
def fx_coin_trail():
    fr = []
    for k in range(4):
        c = blank(16)
        spots = [(12 - k, 4 + (k % 2)), (8 - k, 8), (4 + k, 11 - (k % 2))]
        for i, (x, y) in enumerate(spots):
            c.dot(x, y, 28)
            if i == 0:
                c.dot(x + 1, y, 27); c.dot(x, y + 1, 27)
        fr.append(c.finish(outline=False))
    return fr


# ---------------------------------------------------------------- fx_number_bg 8×8×1 (9-slice)
@fx('fx_number_bg', 1)
def fx_number_bg():
    c = blank(8)
    c.fill(rrect(0, 0, 7, 7, 2), 0)
    return [c.finish(outline=False)]


# ---------------------------------------------------------------- 숫자 폰트
GLYPHS = {
    '0': [".###.", "#...#", "#..##", "#.#.#", "##..#", "#...#", ".###."],
    '1': ["..#..", ".##..", "..#..", "..#..", "..#..", "..#..", ".###."],
    '2': [".###.", "#...#", "....#", "...#.", "..#..", ".#...", "#####"],
    '3': [".###.", "#...#", "....#", "..##.", "....#", "#...#", ".###."],
    '4': ["...#.", "..##.", ".#.#.", "#..#.", "#####", "...#.", "...#."],
    '5': ["#####", "#....", "####.", "....#", "....#", "#...#", ".###."],
    '6': ["..##.", ".#...", "#....", "####.", "#...#", "#...#", ".###."],
    '7': ["#####", "....#", "...#.", "..#..", ".#...", ".#...", ".#..."],
    '8': [".###.", "#...#", "#...#", ".###.", "#...#", "#...#", ".###."],
    '9': [".###.", "#...#", "#...#", ".####", "....#", "...#.", ".##.."],
    '+': [".....", "..#..", "..#..", "#####", "..#..", "..#..", "....."],
    '-': [".....", ".....", ".....", "#####", ".....", ".....", "....."],
    '×': [".....", "#...#", ".#.#.", "..#..", ".#.#.", "#...#", "....."],
    '%': ["##..#", "##..#", "...#.", "..#..", ".#...", "#..##", "#..##"],
}
CHARSET = "0123456789+-×%"
NUM_COLORS = {'dmg': 23, 'block': 13, 'heal': 17, 'luck': 27}  # 피해 orange_2 / 방어 cyan_3 / 회복 lime_3 / 행운 yellow_3


def num_font(color):
    frames = []
    for ch in CHARSET:
        c = Canvas(8, outline=None)
        g = glyph(GLYPHS[ch], 0, 0)
        c.fill(shift(g, 1, 1), 0)  # void 그림자(우하 1px)
        c.fill(g, color)
        im = c.finish(outline=False).crop((0, 0, 6, 8))
        frames.append(im)
    return frames


def build_all():
    out = {}
    for id_, (f, ticks, loop) in FX.items():
        out[id_] = (f(), ticks, loop)
    return out


if __name__ == '__main__':
    base = os.path.join(pxlib.ROOT, 'assets', 'fx')
    allfx = build_all()
    for id_, (frames, ticks, loop) in allfx.items():
        sh = sprite_sheet(frames)
        save_asset(sh, os.path.join(base, id_ + '.png'), 'fx', size=(frames[0].width, frames[0].height), frames=len(frames),
                   ticks=ticks, loop=loop, fps=round(60 / ticks, 2))
    for name, col in NUM_COLORS.items():
        fr = num_font(col)
        sh = sprite_sheet(fr)
        save_asset(sh, os.path.join(base, 'fx_num_' + name + '.png'), 'fx', size=(6, 8), frames=len(fr), charset=CHARSET,
                   glyph=[5, 7], shadow='void 우하 1px')
    print(len(allfx) + len(NUM_COLORS))
