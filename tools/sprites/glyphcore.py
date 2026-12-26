#!/usr/bin/env python3
"""(코어) 코인 엠블럼 글리프 라이브러리 (ART_BIBLE §5.1, §2.4).

16×16, 엠블럼 색 ≤ 4: K(깊은 선) · S(그림자) · L(본색, 밝음) · A(강조 1).
  앞면(☀ 따뜻한 계열) K=plum S=orange_1 L=yellow_4 A=강조색
  뒷면(☾ 차가운 계열) K=ultra_dark S=cyan_1 L=cyan_4 A=강조색
모티프는 아스키 맵(`.`=투명, K S L A) 또는 코드(Canvas)로 정의하고, 16×16 안에 자동 중앙 정렬한다.
L 픽셀의 오른쪽/아래가 비면 자동으로 S(우하 그림자 1px) — `bevel`.

    emblem("fist", "h")            → RGBA 16×16
    emblem("star", "t", accent="magenta_3", deco="spark", flip=True)
"""
import math
import os
import sys

from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pxlib import PAL  # noqa: E402

NAMES = dict(void=0, midnight=1, indigo=2, deep_purple=3, ultra_dark=4, plum=5, ink_purple=6, magenta_1=7,
             magenta_2=8, magenta_3=9, magenta_4=10, cyan_1=11, cyan_2=12, cyan_3=13, cyan_4=14,
             lime_1=15, lime_2=16, lime_3=17, lime_4=18, violet_2=19, violet_3=20, violet_4=21,
             orange_1=22, orange_2=23, orange_3=24, orange_4=25, yellow_2=26, yellow_3=27, yellow_4=28,
             mauve_1=29, mauve_2=30, white=31)

FACE = {
    "h": dict(K=NAMES["plum"], S=NAMES["orange_1"], L=NAMES["yellow_4"], A=NAMES["magenta_3"]),
    "t": dict(K=NAMES["ultra_dark"], S=NAMES["cyan_1"], L=NAMES["cyan_4"], A=NAMES["magenta_3"]),
}
# 스킨 변형: 'ink' = 짙은 모양(L↔K 교환) — 필드 위에서 새겨진 느낌
ACCENTS = ["magenta_3", "lime_3", "violet_3", "yellow_3", "cyan_3", "orange_3", "magenta_4", "white", "lime_4",
           "violet_4", "yellow_4", "orange_2", "magenta_2", "cyan_2", "orange_4", "cyan_4", "lime_2"]


class Canvas:
    def __init__(self, w=16, h=16):
        self.w, self.h = w, h
        self.g = [["."] * w for _ in range(h)]

    def set(self, x, y, c):
        x, y = int(x), int(y)
        if 0 <= x < self.w and 0 <= y < self.h:
            self.g[y][x] = c

    def get(self, x, y):
        return self.g[y][x] if 0 <= x < self.w and 0 <= y < self.h else "."

    def rect(self, x0, y0, x1, y1, c):
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                self.set(x, y, c)

    def line(self, x0, y0, x1, y1, c, th=1):
        n = int(math.ceil(max(abs(x1 - x0), abs(y1 - y0), 1)))
        for i in range(n + 1):
            x = round(x0 + (x1 - x0) * i / n)
            y = round(y0 + (y1 - y0) * i / n)
            for dx in range(th):
                for dy in range(th):
                    self.set(x + dx, y + dy, c)

    def ellipse(self, cx, cy, rx, ry, c, fill=True, inner=None):
        """중심 (cx,cy) 는 실수(픽셀 중심 좌표계). inner=(rx,ry) 이면 고리."""
        for y in range(self.h):
            for x in range(self.w):
                d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2
                if d <= 1.0:
                    if inner is not None:
                        di = ((x - cx) / inner[0]) ** 2 + ((y - cy) / inner[1]) ** 2
                        if di <= 1.0:
                            continue
                    elif not fill:
                        continue
                    self.set(x, y, c)

    def ring(self, cx, cy, r, c, th=1.0):
        self.ellipse(cx, cy, r, r, c, inner=(r - th, r - th))

    def poly(self, pts, c):
        ys = [p[1] for p in pts]
        for y in range(int(min(ys)), int(max(ys)) + 1):
            xs = []
            n = len(pts)
            for i in range(n):
                (x0, y0), (x1, y1) = pts[i], pts[(i + 1) % n]
                if (y0 <= y + 0.5 < y1) or (y1 <= y + 0.5 < y0):
                    xs.append(x0 + (y + 0.5 - y0) * (x1 - x0) / (y1 - y0))
            xs.sort()
            for i in range(0, len(xs) - 1, 2):
                for x in range(int(round(xs[i])), int(round(xs[i + 1]))):
                    self.set(x, y, c)

    def stamp(self, rows, ox=0, oy=0):
        for j, row in enumerate(rows):
            for i, ch in enumerate(row):
                if ch != "." and ch != " ":
                    self.set(ox + i, oy + j, ch)

    def rows(self):
        return ["".join(r) for r in self.g]


def _center(rows):
    """아스키 행들을 16×16 중앙에 정렬(폭·높이가 16 이하)."""
    w = max(len(r) for r in rows)
    rows = [r.ljust(w, ".") for r in rows]
    xs = [x for r in rows for x, ch in enumerate(r) if ch != "."]
    ys = [y for y, r in enumerate(rows) if set(r) != {"."}]
    rows = [r[min(xs):max(xs) + 1] for r in rows[min(ys):max(ys) + 1]]
    w, h = len(rows[0]), len(rows)
    if w > 16 or h > 16:
        raise ValueError("글리프가 16×16 보다 크다: %dx%d" % (w, h))
    c = Canvas()
    ox, oy = (16 - w) // 2, (16 - h) // 2
    c.stamp(rows, ox, oy)
    return c


MOTIFS = {}      # name → ascii rows 또는 callable(Canvas) → None
NOBEVEL = set()  # 자동 그림자를 끄는 모티프


def motif(name, nobevel=False):
    """데코레이터: 함수형 모티프 등록(Canvas 를 받아 그림)."""
    def deco(fn):
        MOTIFS[name] = fn
        if nobevel:
            NOBEVEL.add(name)
        return fn
    return deco


def grid(name, rows, nobevel=False):
    MOTIFS[name] = rows
    if nobevel:
        NOBEVEL.add(name)


def build_rows(name):
    m = MOTIFS[name]
    if callable(m):
        c = Canvas()
        m(c)
        rows = c.rows()
    else:
        rows = _center(m).rows()
    return rows


def _bevel(rows):
    """L 의 오른쪽 또는 아래가 투명이면 S(우하 그림자)."""
    h, w = len(rows), len(rows[0])
    out = [list(r) for r in rows]
    for y in range(h):
        for x in range(w):
            if rows[y][x] == "L":
                r = rows[y][x + 1] if x + 1 < w else "."
                d = rows[y + 1][x] if y + 1 < h else "."
                if r == "." or d == ".":
                    out[y][x] = "S"
    return ["".join(r) for r in out]


def _deco(rows, kind, flip_like=False):
    g = [list(r) for r in rows]

    def put(x, y, c):
        if 0 <= x < 16 and 0 <= y < 16 and g[y][x] == ".":
            g[y][x] = c
    if kind == "spark":          # 우상단 + 좌하단에 십자 반짝
        for (cx, cy) in ((13, 2), (2, 13)):
            put(cx, cy, "L")
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                put(cx + dx, cy + dy, "L" if (cx, cy) == (13, 2) else "A")
    elif kind == "dots":         # 아래 가로 점 3개
        for x in (4, 8, 12):
            put(x, 15, "A")
    elif kind == "dots_top":
        for x in (4, 8, 12):
            put(x, 0, "A")
    elif kind == "corners":      # 네 모서리 점
        for (x, y) in ((0, 0), (15, 0), (0, 15), (15, 15)):
            put(x, y, "A")
    elif kind == "under":        # 밑줄
        for x in range(4, 12):
            put(x, 15, "S")
    elif kind == "plus":
        for dx, dy in ((0, 0), (1, 0), (-1, 0), (0, 1), (0, -1)):
            put(13 + dx, 13 + dy, "A")
    return ["".join(r) for r in g]


def emblem_rows(motif_name, bevel=True, accent_swap=None):
    rows = build_rows(motif_name)
    if bevel and motif_name not in NOBEVEL:
        rows = _bevel(rows)
    return rows


def emblem(motif_name, face="h", accent=None, deco=None, flip=False, ink=False, extra=None):
    """16×16 RGBA 엠블럼. face 'h'(앞·따뜻) / 't'(뒤·차가움). accent=팔레트 이름. ink=L↔K(짙은 모양)."""
    rows = emblem_rows(motif_name)
    if flip:
        rows = [r[::-1] for r in rows]
    if deco:
        rows = _deco(rows, deco)
    cols = dict(FACE[face])
    if accent:
        cols["A"] = NAMES[accent]
    if extra:
        cols.update({k: NAMES[v] for k, v in extra.items()})
    if ink:
        cols["L"], cols["K"] = cols["K"], cols["L"]
    im = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
    px = im.load()
    for y, r in enumerate(rows):
        for x, ch in enumerate(r):
            if ch in cols:
                px[x, y] = PAL[cols[ch]] + (255,)
    return im


def used_colors(im):
    return {p[:3] for p in im.getdata() if p[3]}


