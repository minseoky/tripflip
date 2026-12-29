"""절차 배경 공용 라이브러리 (인덱스 공간에서만 연산 → trip32 밖 색이 생기지 않는다).

- 모든 레이어는 (360, 640) uint8 인덱스 배열. 0~31 = trip32 인덱스, 32 = 투명(mid/near).
- 팔레트 사이클링 의미: 스펙 `indices=[i0..in-1]`, 스텝 s 에서 인덱스 i_k 인 픽셀은
  PAL[ i_{(k - dir*s) mod n} ] 로 보인다. 즉 공간에서 인덱스가 커지는 쪽으로 무늬가 흐른다(dir=+1).
- 순환 링(ΔL* 인접 ≤ 8, 탐색 결과): DEEP=[1,2,3,6](어두운 보라 호흡), RAINBOW=[9,24,26,16,12,20](등명도 무지개),
  MIDH=[4,7,29,15,11,22](어두운 색상환), GLOW=[9,20,13,17](가는 선 전용, ΔL 26 까지).
"""
import os
import sys
import json
import math
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, ".."))
import pxlib  # noqa: E402

ROOT = pxlib.ROOT
PAL = pxlib.PAL
W, H = 640, 360
T = 32  # 투명 인덱스

DEEP = [1, 2, 3, 6]
RAINBOW = [9, 24, 26, 16, 12, 20]
MIDH = [4, 7, 29, 15, 11, 22]
GLOW = [9, 20, 13, 17]
# UIQ2: 2~4막·허브·지도의 바탕 링 — 보라(3·6) 없이 인디고 2단만(ΔL 6.0). 막 색은 Bayer 워시·정적 장식이 맡는다.
DEEP2 = [1, 2]


def lstar_of(c):
    r, g, b = [x / 255 for x in c]
    f = lambda u: ((u + 0.055) / 1.055) ** 2.4 if u > 0.04045 else u / 12.92
    r, g, b = f(r), f(g), f(b)
    y = 0.2126 * r + 0.7152 * g + 0.0722 * b
    return 116 * (y ** (1 / 3) if y > 0.008856 else 7.787 * y + 16 / 116) - 16


LSTAR = np.array([lstar_of(c) for c in PAL] + [0.0], dtype=np.float32)
PAL_RGB = np.array(PAL + [(0, 0, 0)], dtype=np.uint8)

YY, XX = np.mgrid[0:H, 0:W].astype(np.float32)

# 램프 체인(어두움 → 밝음). 배경 램프가 아래에 이어붙어 "한 단계 어둡게"가 항상 정의된다.
CHAINS = {
    "bg": [0, 1, 2, 3, 4],
    "violet": [0, 1, 2, 3, 4, 19, 20, 21],
    "magenta": [0, 1, 2, 5, 7, 8, 9, 10],
    "cyan": [0, 1, 2, 3, 11, 12, 13, 14],
    "lime": [0, 1, 2, 3, 15, 16, 17, 18],
    "orange": [0, 1, 2, 5, 22, 23, 24, 25],
    "yellow": [0, 1, 5, 22, 26, 27, 28],
    "mauve": [0, 1, 6, 29, 30, 31],
}
PRIMARY = {0: "bg", 1: "bg", 2: "bg", 3: "bg", 4: "violet", 5: "magenta", 6: "mauve", 7: "magenta", 8: "magenta",
           9: "magenta", 10: "magenta", 11: "cyan", 12: "cyan", 13: "cyan", 14: "cyan", 15: "lime", 16: "lime",
           17: "lime", 18: "lime", 19: "violet", 20: "violet", 21: "violet", 22: "orange", 23: "orange",
           24: "orange", 25: "orange", 26: "yellow", 27: "yellow", 28: "yellow", 29: "mauve", 30: "mauve",
           31: "mauve"}


def shift_lut(n):
    """램프 n 단계 이동 LUT(n>0 어둡게, n<0 밝게). 33 항목(32=투명 유지)."""
    lut = np.arange(33, dtype=np.uint8)
    for i in range(32):
        ch = CHAINS[PRIMARY[i]]
        k = ch.index(i)
        lut[i] = ch[max(0, min(len(ch) - 1, k - n))]
    return lut


_SHIFT = {n: shift_lut(n) for n in range(-3, 6)}


def shift(arr, n):
    return _SHIFT[n][arr]


def darken_lvl(arr, lvl):
    """픽셀마다 lvl(0..5) 단계 어둡게."""
    out = arr.copy()
    for n in range(1, int(lvl.max()) + 1):
        m = lvl == n
        out[m] = _SHIFT[n][arr[m]]
    return out


def canvas(fill=T):
    return np.full((H, W), fill, dtype=np.uint8)


def put(layer, mask, color):
    if np.isscalar(color):
        layer[mask] = color
    else:
        layer[mask] = color[mask]
    return layer


_BAYER4 = (np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]], dtype=np.float32) + 0.5) / 16.0
BAYER = np.tile(_BAYER4, (H // 4, W // 4))


def wash(layer, mask, color, density):
    """UIQ2: Bayer 4×4 디더 워시. density(스칼라 또는 (H,W) 0..1) 가 문턱보다 큰 픽셀만 color 로 칠한다. 인덱스 공간이라 새 색이 없다."""
    on = mask & (np.asarray(density, dtype=np.float32) > BAYER)
    layer[on] = color
    return layer


def halo_density(cx, cy, r0, r1, peak=1.0, power=1.0):
    """r0(안쪽, peak)에서 r1(바깥, 0)로 줄어드는 원형 밀도장."""
    d = np.hypot(XX - cx, YY - cy)
    return peak * np.clip((r1 - d) / float(r1 - r0), 0, 1) ** power


def remap(arr, table):
    """인덱스 치환({옛: 새}). 투명(32)은 유지."""
    lut = np.arange(33, dtype=np.uint8)
    for a, b in table.items():
        lut[a] = b
    return lut[arr]


def remap_scene(sc, tables, rings=None):
    """Scene 의 레이어를 치환하고 사이클 인덱스도 같은 표로 옮긴다(이웃 중복은 합침). tables: {layer: {옛: 새}}, rings: {cycle name: [새 링]}."""
    for name, tb in tables.items():
        if name in sc.layers:
            sc.layers[name] = remap(sc.layers[name], tb)
    for c in sc.cycles:
        if rings and c["name"] in rings:
            c["indices"] = list(rings[c["name"]])
            continue
        tb = tables.get(c["layer"], {})
        out = []
        for i in c["indices"]:
            j = tb.get(i, i)
            if j not in out:
                out.append(j)
        c["indices"] = out
    return sc


def polar(cx, cy):
    dx, dy = XX - cx, YY - cy
    return np.hypot(dx, dy), np.arctan2(dy, dx)


def disc(cx, cy, r):
    return (XX - cx) ** 2 + (YY - cy) ** 2 <= r * r


def ellipse(cx, cy, rx, ry):
    return ((XX - cx) / rx) ** 2 + ((YY - cy) / ry) ** 2 <= 1.0


def rect(x0, y0, x1, y1):
    return (XX >= x0) & (XX < x1) & (YY >= y0) & (YY < y1)


def bands(field, edges, colors):
    """field 를 edges 로 양자화해 colors[k] 인덱스 배열을 만든다(len(colors)=len(edges)+1)."""
    k = np.digitize(field, edges)
    return np.asarray(colors, dtype=np.uint8)[k]


def ring_phase(phase, ring):
    """정수 위상 배열 → 순환 링 인덱스."""
    r = np.asarray(ring, dtype=np.uint8)
    return r[np.mod(phase, len(ring)).astype(np.int64)]


def sphere_shade(mask_r, dx, dy, ramp, light=(-0.55, -0.6), edges=(0.12, 0.42, 0.72)):
    """구면 셀 셰이딩(좌상 광원). dx,dy: 중심 기준 좌표/반지름(−1..1). ramp 길이 = len(edges)+1 (어두움→밝음)."""
    z = np.sqrt(np.clip(1 - dx * dx - dy * dy, 0, 1))
    lx, ly = light
    lz = math.sqrt(max(0.0, 1 - lx * lx - ly * ly))
    lam = dx * lx + dy * ly + z * lz
    return bands(lam, edges, ramp)


# ---------------------------------------------------------------- 스프라이트
def sprite(rows):
    """pxlib 문자 규칙(. 투명, 0-9 a-v) → (h,w) 인덱스 배열."""
    h, w = len(rows), len(rows[0])
    a = np.full((h, w), T, dtype=np.uint8)
    for y, row in enumerate(rows):
        assert len(row) == w, "행 길이 불일치"
        for x, ch in enumerate(row):
            if ch not in ". ":
                a[y, x] = pxlib.CHAR2IDX[ch]
    return a


def stamp(layer, spr, x, y, flip=False, scale=1, remap=None, under=None):
    """스프라이트를 (x,y) 좌상단에 찍는다. remap: {idx:idx}. 화면 밖은 잘림."""
    s = spr
    if remap:
        s = s.copy()
        for a, b in remap.items():
            s[spr == a] = b
    if flip:
        s = s[:, ::-1]
    if scale > 1:
        s = np.kron(s, np.ones((scale, scale), dtype=np.uint8))
    h, w = s.shape
    x0, y0 = max(0, x), max(0, y)
    x1, y1 = min(W, x + w), min(H, y + h)
    if x0 >= x1 or y0 >= y1:
        return layer
    sub = s[y0 - y:y1 - y, x0 - x:x1 - x]
    dst = layer[y0:y1, x0:x1]
    m = sub != T
    dst[m] = sub[m]
    return layer


# ---------------------------------------------------------------- 대칭·왜곡
def fold_angle(th, n, rot=0.0):
    """각도를 n겹 거울 대칭 쐐기 [0, π/n] 로 접는다(만화경)."""
    seg = 2 * math.pi / n
    a = np.mod(th - rot, seg)
    return np.abs(a - seg / 2) * 1.0 + 0.0  # 0..seg/2 (쐐기 중앙에서 0)


def kaleido_xy(cx, cy, n, rot=0.0):
    r, th = polar(cx, cy)
    a = fold_angle(th, n, rot)
    return r * np.cos(a), r * np.sin(a), r, a


def julia_escape(cx, cy, scale, c, iters=40, hw=320, hh=180, mandel=False, trap_pt=0.0):
    """절반 해상도(320×180)에서 이스케이프 횟수·궤도 트랩을 계산 → ×2 최근접 확대(픽셀 크기 2).
    반환: (esc 정수 배열(0=집합 내부), trap 실수 배열(궤도가 trap_pt 에 가장 가까웠던 거리))."""
    ys, xs = np.mgrid[0:hh, 0:hw].astype(np.float64)
    x = (xs * 2 + 1 - cx) / scale
    y = (ys * 2 + 1 - cy) / scale
    z = x + 1j * y
    cc = z.copy() if mandel else np.full_like(z, c)
    if mandel:
        z = np.zeros_like(z)
    n = np.zeros(z.shape, dtype=np.int32)
    trap = np.full(z.shape, 9.0)
    alive = np.ones(z.shape, dtype=bool)
    for i in range(iters):
        z[alive] = z[alive] ** 2 + cc[alive]
        d = np.abs(z - trap_pt)
        trap = np.where(alive, np.minimum(trap, d), trap)
        esc = alive & (np.abs(z) > 2.0)
        n[esc] = i + 1
        alive &= ~esc
    n[alive] = 0  # 집합 내부
    k = np.ones((2, 2))
    return np.kron(n, k.astype(np.int32)), np.kron(trap, k)


def rows_offset(arr, offsets, fill=None):
    """가로 행 오프셋(글리치·물결). offsets: 길이 H 정수 배열. 좌우 순환."""
    out = np.empty_like(arr)
    for y in range(H):
        out[y] = np.roll(arr[y], int(offsets[y]))
    return out


def sine_offsets(amp, period, phase=0.0, y0=0, y1=H):
    o = np.zeros(H, dtype=np.int64)
    ys = np.arange(y0, y1)
    o[y0:y1] = np.round(amp * np.sin(ys / period * 2 * math.pi + phase)).astype(np.int64)
    return o


# ---------------------------------------------------------------- 저장
def save_layer(arr, path, opaque):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    a = arr.copy()
    if opaque:
        assert not (a == T).any(), "불투명 레이어에 투명 픽셀: %s" % path
    assert a.max() <= T
    im = Image.fromarray(a, "P")
    flat = []
    for r, g, b in PAL:
        flat += [r, g, b]
    flat += [0, 0, 0]
    flat += [0] * (768 - len(flat))
    im.putpalette(flat)
    if opaque:
        im.save(path, optimize=True)
    else:
        im.save(path, optimize=True, transparency=32)


def lstar_rgb(rgb):
    """(H,W,3) uint8 sRGB → L*(float32). 확장 팔레트(pixelcore) 배경은 trip32 인덱스가 아니라 RGB 로 잰다."""
    u = rgb.astype(np.float32) / 255
    f = np.where(u > 0.04045, ((u + 0.055) / 1.055) ** 2.4, u / 12.92)
    y = 0.2126 * f[..., 0] + 0.7152 * f[..., 1] + 0.0722 * f[..., 2]
    return (116 * np.where(y > 0.008856, np.cbrt(y), 7.787 * y + 16 / 116) - 16).astype(np.float32)


def composite_png(bgdir, meta):
    """레이어 PNG(RGBA) 를 far→mid→near 로 합성한 RGB(H,W,3). tile_y·패럴랙스 없이 스크롤 0 상태."""
    out = None
    for l in meta["layers"]:
        im = np.array(Image.open(os.path.join(bgdir, l["file"])).convert("RGBA"))
        if out is None:
            out = im[..., :3].copy()
        else:
            m = im[..., 3] > 0
            out[m] = im[..., :3][m]
    return out


def load_layer(path):
    im = Image.open(path)
    a = np.array(im.convert("P") if im.mode != "P" else im, dtype=np.uint8)
    return a


def colors_used(*layers):
    s = set()
    for l in layers:
        if l is not None:
            s |= set(int(v) for v in np.unique(l) if v != T)
    return sorted(s)


def cycle_stats(arr, indices):
    """레이어에서 사이클 그룹이 차지하는 면적 비율(화면 대비)."""
    m = np.isin(arr, indices)
    return float(m.sum()) / (W * H)


def max_adjacent_dl(indices):
    n = len(indices)
    return float(max(abs(LSTAR[indices[i]] - LSTAR[indices[(i + 1) % n]]) for i in range(n)))


class Scene:
    """한 배경 세트(레이어 + 사이클 스펙)."""

    def __init__(self, slug, title):
        self.slug = slug
        self.title = title
        self.layers = {}      # name -> array
        self.parallax = {"far": 0.0, "mid": 0.25, "near": 0.5}
        self.cycles = []
        self.extra = {}

    def set(self, name, arr):
        self.layers[name] = arr
        return self

    def cycle(self, name, layer, indices, fps, dir=1, thin=False, note=""):
        self.cycles.append({"name": name, "layer": layer, "indices": list(indices), "fps": fps, "dir": dir,
                            "thin": thin, "note": note})
        return self

    def write(self, outdir=None):
        outdir = outdir or os.path.join(ROOT, "assets", "bg")
        files = []
        for name in ("far", "mid", "near"):
            if name not in self.layers:
                continue
            p = os.path.join(outdir, "bg_%s_%s.png" % (self.slug, name))
            save_layer(self.layers[name], p, opaque=(name == "far"))
            files.append(p)
        cyc = []
        for c in self.cycles:
            c = dict(c)
            arr = self.layers[c["layer"]]
            c["area_frac"] = round(cycle_stats(arr, c["indices"]), 4)
            c["max_adjacent_dl"] = round(max_adjacent_dl(c["indices"]), 1)
            c["max_speed_mult"] = 2.0
            c["area_limit"] = 0.08 if c.get("thin") else 1.0
            c["max_fps_at_2x"] = c["fps"] * 2
            cyc.append(c)
        used = colors_used(*self.layers.values())
        meta = {
            "id": "bg_%s" % self.slug, "kind": "bg", "size": [W, H], "frames": 1,
            "title": self.title,
            "layers": [{"name": n, "file": "bg_%s_%s.png" % (self.slug, n), "parallax": self.parallax[n],
                        "opaque": n == "far"} for n in ("far", "mid", "near") if n in self.layers],
            "cycles": cyc,
            "cycle_semantics": "step s: pixel with indices[k] shows PAL[indices[(k - dir*s) mod n]]; step=floor(t*fps*speedMult)",
            "trip_speed_mult": [1, 1.25, 1.5, 2],
            "reduce_fx": "cycle step 0 fixed, wobble off",
            "colors": used, "color_count": len(used),
        }
        meta.update({k: v for k, v in self.extra.items() if v is not None})
        with open(os.path.join(outdir, "bg_%s.json" % self.slug), "w", encoding="utf-8") as f:
            json.dump(meta, f, ensure_ascii=False, indent=1)
        for p in files:
            errs = pxlib.check_png(p, W, H)
            assert not errs, (p, errs)
        return meta


def to_rgb(arr):
    """인덱스 배열 → RGB(H,W,3) (투명은 마젠타 체크로 표시하지 않고 검정)."""
    return PAL_RGB[arr]


def composite(layers_order, offsets=None):
    """far→mid→near 합성 인덱스 배열."""
    out = None
    for i, a in enumerate(layers_order):
        if a is None:
            continue
        if out is None:
            out = a.copy()
        else:
            m = a != T
            out[m] = a[m]
    return out


# ---------------------------------------------------------------- 공용 구성 요소
def lvl_map(y0=84, step=28, slope=0.10, cx=320, warp=5.0, maxl=3):
    """정숙 영역 단계(0=밝은 장식 가능 … maxl=가장 차분). 위쪽에서 아래로 밴드 윤곽으로 어두워진다."""
    q = (YY - y0 + slope * np.abs(XX - cx) + warp * np.sin(XX / 41.0) + warp * 0.6 * np.sin(XX / 17.0 + 1.3)) / step
    return np.clip(np.ceil(q), 0, maxl).astype(np.int64)


def star_points(rng, n, mask, min_dist=14, tries=4000):
    pts = []
    for _ in range(tries):
        if len(pts) >= n:
            break
        x, y = int(rng.integers(2, W - 2)), int(rng.integers(2, H - 2))
        if not mask[y, x]:
            continue
        if any((x - a) ** 2 + (y - b) ** 2 < min_dist ** 2 for a, b in pts):
            continue
        pts.append((x, y))
    return pts


SPARK5 = sprite([
    "..a..",
    "..a..",
    "aaaaa",
    "..a..",
    "..a..",
])


def mode_filter(arr, k=3):
    """k×k 최빈값 필터(정수 배열). 프랙탈 경계의 잔 노이즈를 정돈된 밴드로 만든다."""
    vals = np.unique(arr)
    pad = k // 2
    best = np.full(arr.shape, -1, dtype=np.int32)
    out = arr.copy()
    for v in vals:
        m = (arr == v).astype(np.int32)
        mp = np.pad(m, pad, mode="edge")
        c = np.cumsum(np.cumsum(mp, axis=0), axis=1)
        c = np.pad(c, ((1, 0), (1, 0)))
        h, w = arr.shape
        cnt = c[k:k + h, k:k + w] - c[:h, k:k + w] - c[k:k + h, :w] + c[:h, :w]
        upd = cnt > best
        out[upd] = v
        best[upd] = cnt[upd]
    return out
