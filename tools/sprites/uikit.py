"""UI·로고·이모트용 인덱스 캔버스 도구 (trip32 팔레트 인덱스 배열 → pxlib.save).

Idx: H×W int16 배열, -1 = 투명, 0~31 = trip32 인덱스. 모든 색이 인덱스라 팔레트 밖 색이 생길 수 없다.
"""
import json
import os
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pxlib  # noqa: E402

ROOT = pxlib.ROOT
PAL = pxlib.PAL
PARR = np.array(PAL, dtype=np.uint8)

# 팔레트 인덱스 이름(가독용)
VOID, MIDNIGHT, INDIGO, DEEP, ULTRA, PLUM, INK = 0, 1, 2, 3, 4, 5, 6
MAG1, MAG2, MAG3, MAG4 = 7, 8, 9, 10
CY1, CY2, CY3, CY4 = 11, 12, 13, 14
LI1, LI2, LI3, LI4 = 15, 16, 17, 18
VI2, VI3, VI4 = 19, 20, 21
OR1, OR2, OR3, OR4 = 22, 23, 24, 25
YE2, YE3, YE4 = 26, 27, 28
MAU1, MAU2, WHITE = 29, 30, 31

# 문자 맵용: '.'=투명, 0-9 a-v = 인덱스
CH = pxlib.CHAR2IDX


class Idx:
    def __init__(self, w, h, fill=-1):
        self.w, self.h = w, h
        self.a = np.full((h, w), fill, dtype=np.int16)

    @classmethod
    def from_rows(cls, rows, remap=None):
        h, w = len(rows), len(rows[0])
        im = cls(w, h)
        for y, r in enumerate(rows):
            assert len(r) == w, "행 %d 길이 %d != %d" % (y, len(r), w)
            for x, c in enumerate(r):
                if c in ". ":
                    continue
                v = remap[c] if remap and c in remap else CH[c]
                im.a[y, x] = v
        return im

    def copy(self):
        o = Idx(self.w, self.h)
        o.a = self.a.copy()
        return o

    def set(self, x, y, c):
        if 0 <= x < self.w and 0 <= y < self.h:
            self.a[y, x] = c

    def get(self, x, y):
        if 0 <= x < self.w and 0 <= y < self.h:
            return int(self.a[y, x])
        return -1

    def rect(self, x, y, w, h, c):
        x0, y0 = max(x, 0), max(y, 0)
        x1, y1 = min(x + w, self.w), min(y + h, self.h)
        if x1 > x0 and y1 > y0:
            self.a[y0:y1, x0:x1] = c

    def hline(self, x, y, n, c):
        self.rect(x, y, n, 1, c)

    def vline(self, x, y, n, c):
        self.rect(x, y, 1, n, c)

    def fill_mask(self, m, c):
        self.a[m] = c

    def blit(self, o, x, y):
        for yy in range(o.h):
            for xx in range(o.w):
                v = o.a[yy, xx]
                if v >= 0:
                    self.set(x + xx, y + yy, int(v))

    def mask(self):
        return self.a >= 0

    def to_rgba(self):
        out = np.zeros((self.h, self.w, 4), dtype=np.uint8)
        m = self.a >= 0
        out[m, :3] = PARR[self.a[m]]
        out[m, 3] = 255
        return Image.fromarray(out, "RGBA")

    def outline(self, c, diag=False):
        """불투명 픽셀 바깥 1px 에 색 c (4방향, diag=True 면 8방향)."""
        m = self.mask()
        d = dilate(m, diag) & ~m
        self.a[d] = c


def shift(m, dx, dy):
    """불리언 배열 평행이동(밖은 False)."""
    h, w = m.shape
    o = np.zeros_like(m)
    ys0, ys1 = max(0, dy), min(h, h + dy)
    xs0, xs1 = max(0, dx), min(w, w + dx)
    o[ys0:ys1, xs0:xs1] = m[ys0 - dy:ys1 - dy, xs0 - dx:xs1 - dx]
    return o


def dilate(m, diag=False):
    o = m.copy()
    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        o |= shift(m, dx, dy)
    if diag:
        for dx, dy in ((1, 1), (-1, 1), (1, -1), (-1, -1)):
            o |= shift(m, dx, dy)
    return o


def erode(m):
    o = m.copy()
    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        o &= shift(m, dx, dy)
    return o


def rounded_mask(w, h, ins=(4, 2, 1, 1)):
    """둥근 사각 마스크. ins[i] = i번째 행/열의 모서리 안쪽 깎임(대칭 계단)."""
    m = np.ones((h, w), bool)
    for i, n in enumerate(ins):
        m[i, :n] = False
        m[i, w - n:] = False
        m[h - 1 - i, :n] = False
        m[h - 1 - i, w - n:] = False
    return m


def hstack(frames, gap=0):
    w = sum(f.w for f in frames) + gap * (len(frames) - 1)
    h = max(f.h for f in frames)
    o = Idx(w, h)
    x = 0
    for f in frames:
        o.blit(f, x, 0)
        x += f.w + gap
    return o


def save_asset(idx, sub, aid, kind, frames=1, **extra):
    """assets/<sub>/<aid>.png + .json. 프레임 크기 = 전체 폭/frames."""
    path = os.path.join(ROOT, "assets", sub, aid + ".png")
    pxlib.save(idx.to_rgba(), path)
    errs = pxlib.check_png(path, idx.w, idx.h)
    assert not errs, (aid, errs)
    meta = {"id": aid, "kind": kind, "size": [idx.w // frames, idx.h], "frames": frames}
    meta.update(extra)
    with open(os.path.join(ROOT, "assets", sub, aid + ".json"), "w", encoding="utf-8") as f:
        json.dump(meta, f, ensure_ascii=False, indent=1)
        f.write("\n")
    return path


def sheet_png(images, path, scale=4, cols=8, labels=None, bg=(24, 18, 52, 255)):
    """검수용 확대 시트."""
    os.makedirs(os.path.dirname(path), exist_ok=True)
    pxlib.contact_sheet([i.to_rgba() if isinstance(i, Idx) else i for i in images],
                        labels, scale=scale, cols=cols, bg=bg).convert("RGB").save(path)


def nine_patch(src, x, y, w, h, corner, sw, sh):
    """src(Idx) 의 (x,y,w,h) 영역을 9-slice 로 sw×sh 에 그린다(렌더러 nine() 과 같은 규칙, 코너 = corner)."""
    o = Idx(sw, sh)
    s = corner
    mw, mh = w - 2 * s, h - 2 * s
    iw, ih = sw - 2 * s, sh - 2 * s
    S = src.a

    def put(dx, dy, sx, sy, cw, ch, tw=None, th=None):
        tw = tw or cw
        th = th or ch
        for yy in range(th):
            for xx in range(tw):
                v = S[sy + (yy * ch) // th, sx + (xx * cw) // tw]
                if v >= 0:
                    o.set(dx + xx, dy + yy, int(v))

    put(0, 0, x, y, s, s)
    put(sw - s, 0, x + w - s, y, s, s)
    put(0, sh - s, x, y + h - s, s, s)
    put(sw - s, sh - s, x + w - s, y + h - s, s, s)
    put(s, 0, x + s, y, mw, s, iw, s)
    put(s, sh - s, x + s, y + h - s, mw, s, iw, s)
    put(0, s, x, y + s, s, mh, s, ih)
    put(sw - s, s, x + w - s, y + s, s, mh, s, ih)
    put(s, s, x + s, y + s, mw, mh, iw, ih)
    return o
