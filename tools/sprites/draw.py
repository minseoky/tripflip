"""코드 드로잉 공용 툴킷(trip32). 마스크(불리언 배열) 도형 + 램프 셰이딩 + 자동 외곽선.

    from draw import Canvas, disc, rect, poly, line, RAMP
    c = Canvas(24)
    c.shade(disc(11.5, 11.5, 8), RAMP['mag'])      # 하드 셀 3단(좌상 밝음/우하 어두움)
    c.dot(9, 8, 10)                                # 팔레트 번호로 1픽셀
    im = c.finish()                                # 외곽선 ink_purple 1px, RGBA 반환
모든 도형 좌표는 "픽셀 중심" 기준(정수 = 한 픽셀 중심). 안티에일리어싱 없음.
"""
import os, sys
import numpy as np
from PIL import Image, ImageDraw

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pxlib  # noqa: E402

PAL = pxlib.PAL
INK, PLUM, UVD = 6, 5, 4  # 외곽선 색: ink_purple / plum / ultra_dark
# 램프: [그림자, 기본, 네온(밝음), 하이라이트]
RAMP = {
    'mag': [7, 8, 9, 10], 'cyn': [11, 12, 13, 14], 'lim': [15, 16, 17, 18],
    'vio': [4, 19, 20, 21], 'org': [22, 23, 24, 25], 'yel': [22, 26, 27, 28],
    'mau': [29, 30, 31, 31], 'bg': [2, 3, 4, 19],
}
VOID, MID, INDIGO, DPURP = 0, 1, 2, 3
WHITE = 31

_cache = {}


def _mask_img(size):
    return Image.new('L', (size, size), 0)


class _Shape:
    """마스크 팩토리가 쓰는 전역 캔버스 크기."""
    size = 24


def set_size(n):
    _Shape.size = n


def _w():
    return _Shape.size


def disc(cx, cy, r):
    n = _w()
    yy, xx = np.mgrid[0:n, 0:n]
    return ((xx - cx) ** 2 + (yy - cy) ** 2) <= r * r + 0.25


def ell(cx, cy, rx, ry):
    n = _w()
    yy, xx = np.mgrid[0:n, 0:n]
    return (((xx - cx) / (rx + 0.01)) ** 2 + ((yy - cy) / (ry + 0.01)) ** 2) <= 1.0 + 0.12 / max(1, min(rx, ry))


def ring(cx, cy, r_out, r_in):
    return disc(cx, cy, r_out) & ~disc(cx, cy, r_in)


def rect(x0, y0, x1, y1):
    n = _w()
    m = np.zeros((n, n), bool)
    if x1 < 0 or y1 < 0 or x0 >= n or y0 >= n or x1 < x0 or y1 < y0:
        return m
    m[max(0, y0):min(n - 1, y1) + 1, max(0, x0):min(n - 1, x1) + 1] = True
    return m


def rrect(x0, y0, x1, y1, r=1):
    """모서리를 r 만큼 깎은 사각형(r=1: 모서리 1픽셀 제거)."""
    m = rect(x0, y0, x1, y1)
    for dx, dy in ((x0, y0), (x1, y0), (x0, y1), (x1, y1)):
        for i in range(r):
            for j in range(r - i):
                xx = dx + (i if dx == x0 else -i)
                yy = dy + (j if dy == y0 else -j)
                m[yy, xx] = False
    return m


def poly(pts):
    im = _mask_img(_w())
    ImageDraw.Draw(im).polygon([(float(x), float(y)) for x, y in pts], fill=255)
    return np.array(im) > 0


def line(p0, p1, w=1):
    im = _mask_img(_w())
    ImageDraw.Draw(im).line([tuple(map(int, p0)), tuple(map(int, p1))], fill=255, width=w)
    return np.array(im) > 0


def pts(*ps):
    n = _w()
    m = np.zeros((n, n), bool)
    for x, y in ps:
        if 0 <= x < n and 0 <= y < n:
            m[y, x] = True
    return m


def shift(m, dx, dy):
    out = np.zeros_like(m)
    h, w = m.shape
    ys0, ys1 = max(0, dy), min(h, h + dy)
    xs0, xs1 = max(0, dx), min(w, w + dx)
    out[ys0:ys1, xs0:xs1] = m[ys0 - dy:ys1 - dy, xs0 - dx:xs1 - dx]
    return out


def glyph(rows, x, y, ch='#'):
    """ASCII 비트맵 → 마스크. rows: 문자열 리스트, ch 가 켜진 픽셀."""
    n = _w()
    m = np.zeros((n, n), bool)
    for j, r in enumerate(rows):
        for i, c in enumerate(r):
            if c == ch and 0 <= x + i < n and 0 <= y + j < n:
                m[y + j, x + i] = True
    return m


class Canvas:
    def __init__(self, size, outline=INK):
        self.n = size
        set_size(size)
        self.a = np.full((size, size), -1, np.int16)
        self.outline = outline

    # --- 칠하기 -------------------------------------------------------
    def fill(self, mask, color):
        self.a[mask] = color
        return self

    def dot(self, x, y, color):
        if 0 <= x < self.n and 0 <= y < self.n:
            self.a[y, x] = color
        return self

    def dots(self, lst, color=None):
        for t in lst:
            self.dot(t[0], t[1], color if color is not None else t[2])
        return self

    def shade(self, mask, ramp, hl=1, sh=1, spec=None, lo=0, mid=1, hi=2):
        """하드 셀 3단. hl/sh = 밝은/어두운 띠 폭(대각 이동 거리). spec=(x,y) 하이라이트 1px."""
        light = np.zeros_like(mask)
        dark = np.zeros_like(mask)
        for d in range(1, hl + 1):
            light |= mask & ~shift(mask, d, d)
        for d in range(1, sh + 1):
            dark |= mask & ~shift(mask, -d, -d)
        self.a[mask] = ramp[mid]
        self.a[light] = ramp[hi]
        self.a[dark & ~light] = ramp[lo]
        if spec:
            for p in (spec if isinstance(spec[0], (tuple, list)) else [spec]):
                if mask[p[1], p[0]]:
                    self.a[p[1], p[0]] = ramp[3]
        return self

    def shade_v(self, mask, ramp, split=None):
        """원통형: 위 밝음 / 가운데 기본 / 아래 어두움(세로 띠)."""
        ys = np.where(mask.any(1))[0]
        y0, y1 = ys.min(), ys.max()
        h = y1 - y0 + 1
        yy = np.arange(self.n)[:, None] * np.ones((1, self.n), int)
        self.a[mask] = ramp[1]
        self.a[mask & (yy < y0 + max(1, h // 4))] = ramp[2]
        self.a[mask & (yy > y1 - max(1, h // 4))] = ramp[0]
        return self

    def hline(self, x0, x1, y, color):
        for x in range(x0, x1 + 1):
            self.dot(x, y, color)
        return self

    def vline(self, x, y0, y1, color):
        for y in range(y0, y1 + 1):
            self.dot(x, y, color)
        return self

    def stroke(self, p0, p1, color, w=1):
        self.a[line(p0, p1, w)] = color
        return self

    # --- 마무리 -------------------------------------------------------
    def alpha(self):
        return self.a >= 0

    def finish(self, outline=True):
        a = self.a.copy()
        if outline and self.outline is not None:
            op = a >= 0
            pad = np.pad(op, 1)
            nb = pad[:-2, 1:-1] | pad[2:, 1:-1] | pad[1:-1, :-2] | pad[1:-1, 2:]
            a[(~op) & nb] = self.outline
        return to_rgba(a)

    def edge_touch(self):
        """외곽선까지 포함해 캔버스 가장자리를 침범하는지(침범하면 True)."""
        op = self.a >= 0
        return bool(op[0].any() or op[-1].any() or op[:, 0].any() or op[:, -1].any())


def to_rgba(a):
    h, w = a.shape
    im = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    px = im.load()
    for y in range(h):
        for x in range(w):
            if a[y, x] >= 0:
                r, g, b = PAL[int(a[y, x])]
                px[x, y] = (r, g, b, 255)
    return im


def from_rgba(im):
    im = im.convert('RGBA')
    h, w = im.height, im.width
    a = np.full((h, w), -1, np.int16)
    lut = {PAL[i]: i for i in range(32)}
    px = im.load()
    for y in range(h):
        for x in range(w):
            r, g, b, al = px[x, y]
            if al >= 128:
                a[y, x] = lut[(r, g, b)]
    return a


def sprite_sheet(frames):
    """RGBA 프레임 리스트 → 가로 시트."""
    w = sum(f.width for f in frames)
    h = max(f.height for f in frames)
    sh = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    x = 0
    for f in frames:
        sh.alpha_composite(f, (x, 0))
        x += f.width
    return sh


def write_meta(path, **meta):
    import json
    with open(os.path.splitext(path)[0] + '.json', 'w', encoding='utf-8') as fh:
        json.dump(meta, fh, ensure_ascii=False)


def save_asset(im, path, kind, size=None, frames=1, **extra):
    pxlib.save(im, path)
    base = os.path.splitext(os.path.basename(path))[0]
    meta = dict(id=base, kind=kind, size=list(size or (im.width // frames, im.height)), frames=frames)
    meta.update(extra)
    write_meta(path, **meta)
    return path


def mock_bg_sheet(items, scale=1, cols=16, pad=4, bgs=((29, 29, 70), (230, 225, 240)), labels=False, cell=None):
    """아이콘 목업: 인디고 / 밝은 면 위에 ×scale 로 나열."""
    from PIL import ImageDraw as D
    cw = (cell or max(i.width for _, i in items)) * scale + pad * 2
    ch = (cell or max(i.height for _, i in items)) * scale + pad * 2
    rows = (len(items) + cols - 1) // cols
    outs = []
    for bg in bgs:
        sh = Image.new('RGBA', (cw * cols, ch * rows), bg + (255,))
        for n, (name, im) in enumerate(items):
            x, y = (n % cols) * cw + pad, (n // cols) * ch + pad
            sh.alpha_composite(pxlib.upscale(im, scale) if scale > 1 else im, (x, y))
        outs.append(sh)
    return outs


import math


def star(cx, cy, R, r, n=4, rot=-90):
    p = []
    for i in range(n * 2):
        a = math.radians(rot + i * 180 / n)
        rr = R if i % 2 == 0 else r
        p.append((cx + rr * math.cos(a), cy + rr * math.sin(a)))
    return poly(p)


def heart(cx, cy, s):
    """s: 반폭. 두 원 + 아래 삼각형."""
    m = disc(cx - s / 2, cy - s / 3, s / 2 + 0.6) | disc(cx + s / 2, cy - s / 3, s / 2 + 0.6)
    m |= poly([(cx - s - 0.3, cy - s / 5), (cx + s + 0.3, cy - s / 5), (cx, cy + s + 0.5)])
    return m


def sparkle(cx, cy, r):
    """네 갈래 반짝(십자 + 중심)."""
    return line((cx - r, cy), (cx + r, cy)) | line((cx, cy - r), (cx, cy + r))


def arc(cx, cy, r_out, r_in, a0, a1):
    """각도 a0→a1(도, 0=오른쪽, 시계방향 증가)의 호 마스크."""
    n = _w()
    yy, xx = np.mgrid[0:n, 0:n]
    dx, dy = xx - cx, yy - cy
    r2 = dx * dx + dy * dy
    ang = (np.degrees(np.arctan2(dy, dx)) - a0) % 360
    return (r2 <= r_out * r_out + 0.25) & (r2 >= r_in * r_in) & (ang <= (a1 - a0) % 360)


def arrow_head(cx, cy, rm, a_end, w=3.2, ln=4.5):
    """호 끝(각도 a_end, 반지름 rm)에서 시계방향으로 향하는 화살촉 삼각형 마스크."""
    p0 = (cx + (rm + w) * math.cos(math.radians(a_end)), cy + (rm + w) * math.sin(math.radians(a_end)))
    p1 = (cx + (rm - w) * math.cos(math.radians(a_end)), cy + (rm - w) * math.sin(math.radians(a_end)))
    t = math.radians(a_end + 90)
    tip = (cx + rm * math.cos(math.radians(a_end)) + ln * math.cos(t), cy + rm * math.sin(math.radians(a_end)) + ln * math.sin(t))
    return poly([p0, p1, tip])


def rmask(fn, cx, cy, deg=0.0):
    """로컬 좌표 (u 오른쪽, v 아래) 술어 fn(u, v) → 회전·이동된 마스크."""
    n = _w()
    yy, xx = np.mgrid[0:n, 0:n]
    dx, dy = xx - cx, yy - cy
    t = math.radians(-deg)
    u = dx * math.cos(t) - dy * math.sin(t)
    v = dx * math.sin(t) + dy * math.cos(t)
    return fn(u, v)
