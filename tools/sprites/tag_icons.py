#!/usr/bin/env python3
"""A7 전략 태그 아이콘 9종 × (9×9, 11×11) + 직업 표지(왕관) 2단계 → data/ui_glyphs.json + out/art/job_sheet_3.png (검수).

형식은 src/client/gfx/cursechip.js 의 ICONS 와 같다: 행 문자열, '1' = 칠함(색은 클라이언트가 태그 색으로 입힌다).
단색 마스크라 색약이어도 **모양**으로 구분된다(연속=가로 고리 3 / 잭팟=세로 타원 / 복제=겹친 원 2 / 상태=물방울+점 …).
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from glyphcore import Canvas, PAL, Image  # noqa: E402
from pxlib import ROOT, contact_sheet  # noqa: E402

TAGS = ["heat", "streak", "jackpot", "clone", "block", "status", "draw", "tails", "curse"]


def ring(n, c, ox, oy):
    """n×n 속 빈 원(둥근 사각 근사) 을 (ox,oy) 에 합친다."""
    cx = cy = (n - 1) / 2.0
    r = n / 2.0
    for y in range(n):
        for x in range(n):
            d = ((x - cx) ** 2 + (y - cy) ** 2) ** 0.5
            if r - 1.15 <= d <= r - 0.1:
                c.set(ox + x, oy + y, "1")


def moon(n):
    c = Canvas(n, n)
    cx = cy = (n - 1) / 2.0
    r = n / 2.0 - 0.3
    ix, iy, ir = cx + n * 0.27, cy - n * 0.1, n * 0.42
    for y in range(n):
        for x in range(n):
            if ((x - cx) ** 2 + (y - cy) ** 2) ** 0.5 <= r and ((x - ix) ** 2 + (y - iy) ** 2) ** 0.5 > ir:
                c.set(x, y, "1")
    return c.rows()


RING = {
    9: ["..11111..", ".11...11.", "1.......1", "1.......1", "1.......1", "1.......1", "1.......1", ".11...11.", "..11111.."],
    11: ["...11111...", "..11...11..", ".11.....11.", "1.........1", "1.........1", "1.........1", "1.........1",
         "1.........1", ".11.....11.", "..11...11..", "...11111..."],
}


def cracked(n):
    """금 간 원: 링 + 위에서 아래로 지그재그 금. 링의 위·아래 한 점을 비워 금이 링을 가른다."""
    c = Canvas(n, n)
    for y, r in enumerate(RING[n]):
        for x, ch in enumerate(r):
            if ch == "1":
                c.set(x, y, "1")
    m = n // 2
    if n == 9:
        path = [(4, 1), (3, 2), (5, 3), (4, 4), (5, 5), (3, 6), (4, 7)]
    else:
        path = [(5, 1), (4, 2), (6, 3), (5, 4), (6, 5), (4, 6), (5, 7), (4, 8), (5, 9)]
    c.set(m, 0, ".")
    c.set(m, n - 1, ".")
    for (x, y) in path:
        c.set(x, y, "1")
    return c.rows()


def chain(n, w, h, step, dy):
    """속 빈 사각 고리 3 개를 가로로 step 씩 어긋나게(가운데는 dy 만큼 아래) 겹친 사슬."""
    c = Canvas(n, n)
    top = (n - h - dy) // 2
    for i in range(3):
        x0, y0 = i * step, top + (dy if i == 1 else 0)
        for y in range(h):
            for x in range(w):
                if x in (0, w - 1) or y in (0, h - 1):
                    if (x in (0, w - 1)) and (y in (0, h - 1)):
                        continue
                    c.set(x0 + x, y0 + y, "1")
    return c.rows()


def stack(n, w, h, dx, dy, k):
    """카드 k 장을 (dx,dy) 씩 어긋나게 쌓는다. 뒤 카드는 앞 카드 영역에서 지워진다."""
    c = Canvas(n, n)
    for i in range(k):
        x0, y0 = i * dx, i * dy
        for y in range(y0, y0 + h):
            for x in range(x0, x0 + w):
                edge = x in (x0, x0 + w - 1) or y in (y0, y0 + h - 1)
                c.set(x, y, "1" if edge else ".")
    return c.rows()


def clone(n, r, off):
    """속 빈 원(원본) 뒤에 속 찬 원(복제)이 겹친다."""
    c = Canvas(n, n)
    ring(r, c, 0, 0)
    cx = cy = (r - 1) / 2.0
    for y in range(r):
        for x in range(r):
            if ((x - cx) ** 2 + (y - cy) ** 2) ** 0.5 <= r / 2.0 - 0.1:
                c.set(off + x, off + y, "1")
    return c.rows()


G = {
    "heat": {
        9: ["....1....", "...11....", "...111...", "..1111.1.", ".1111111.", ".1111111.", ".1111111.", "..11111..",
            "...111..."],
        11: [".....1.....", "....11.....", "....111....", "...1111..1.", "..11111.11.", ".111111111.", ".111111111.",
             ".111111111.", "..1111111..", "...11111...", "....111...."],
    },
    "streak": {
        9: chain(9, 5, 4, 2, 2),
        11: chain(11, 5, 5, 3, 2),
    },
    "jackpot": {
        9: ["...111...", "..11111..", "..11.11..", "..11.11..", "..11.11..", "..11.11..", "..11.11..", "..11111..",
            "...111..."],
        11: ["....111....", "...11111...", "...11.11...", "...11.11...", "...11.11...", "...11.11...", "...11.11...",
             "...11.11...", "...11.11...", "...11111...", "....111...."],
    },
    "clone": {9: clone(9, 6, 3), 11: clone(11, 7, 4)},
    "block": {
        9: ["111111111", "111111111", "111111111", "111111111", ".1111111.", ".1111111.", "..11111..", "...111...",
            "....1...."],
        11: ["11111111111", "11111111111", "11111111111", "11111111111", "11111111111", ".111111111.", ".111111111.",
             "..1111111..", "...11111...", "....111....", ".....1....."],
    },
    "status": {
        9: ["...1....1", "..111....", "..111..1.", ".11111...", ".11111..1", "1111111..", "1111111..", ".11111...",
            "..111...."],
        11: ["...11......", "..1111...11", "..1111...11", ".111111....", ".111111.11.", "1111111.11.", "1111111....",
             "1111111..11", ".11111...11", "..11111....", "...111....."],
    },
    "draw": {9: stack(9, 5, 7, 2, 1, 3), 11: stack(11, 6, 8, 2, 1, 3)},
    "tails": {9: moon(9), 11: moon(11)},
    "curse": {9: cracked(9), 11: cracked(11)},
}

CROWN = {
    "s": ["1..1..1", "11.1.11", "1111111", "1111111", "1111111"],
    "l": ["1....1....1", "11..111..11", "111.111.111", "11111111111", "11111111111", "1.1.1.1.1.1", "11111111111"],
}


def check():
    for t in TAGS:
        for n in (9, 11):
            rows = G[t][n]
            assert len(rows) == n and all(len(r) == n for r in rows), (t, n, len(rows), [len(r) for r in rows])
    seen = {}
    for t in TAGS:
        for n in (9, 11):
            k = (n, tuple(G[t][n]))
            assert k not in seen, (t, seen.get(k))
            seen[k] = t
    for k, rows in CROWN.items():
        assert len({len(r) for r in rows}) == 1, k


def build():
    check()
    spec = json.load(open(os.path.join(ROOT, "data/v2/job_spec.json"), encoding="utf-8"))
    tags = {}
    for t in TAGS:
        tags[t] = {"name": spec["tags"][t]["name"], "color": spec["tags"][t]["color"], "i9": G[t][9], "i11": G[t][11]}
    out = {
        "_doc": "A7: 전략 태그 아이콘(9×9·11×11)·직업 표지(왕관 s=7×5, l=11×7). '1'=칠함(단색 마스크, 색은 tags[].color 또는 UI 색). "
                "cursechip.js 의 ICONS 와 같은 형식. tools/sprites/tag_icons.py 로 생성.",
        "order": TAGS,
        "tags": tags,
        "job": {"s": CROWN["s"], "l": CROWN["l"], "color": "#ffd23f"},
    }
    with open(os.path.join(ROOT, "data/ui_glyphs.json"), "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
    return out


def hexrgb(s):
    return tuple(int(s[i:i + 2], 16) for i in (1, 3, 5))


def paint(rows, col):
    im = Image.new("RGBA", (len(rows[0]), len(rows)), (0, 0, 0, 0))
    for y, r in enumerate(rows):
        for x, ch in enumerate(r):
            if ch == "1":
                im.putpixel((x, y), col + (255,))
    return im


def sheet():
    out = build()
    W = 14
    for n, key in ((9, "i9"), (11, "i11")):
        pass
    cells, labs = [], []
    for mode in ("color", "gray"):
        for key in ("i9", "i11"):
            for t in TAGS:
                col = hexrgb(out["tags"][t]["color"])
                if mode == "gray":
                    g = int(0.3 * col[0] + 0.59 * col[1] + 0.11 * col[2])
                    col = (g, g, g)
                cell = Image.new("RGBA", (W, W), PAL[3] + (255,))
                im = paint(out["tags"][t][key], col)
                cell.alpha_composite(im, ((W - im.width) // 2, (W - im.height) // 2))
                cells.append(cell)
                labs.append(t[:6])
    for k in ("s", "l"):
        cell = Image.new("RGBA", (W, W), PAL[3] + (255,))
        im = paint(out["job"][k], hexrgb(out["job"]["color"]))
        cell.alpha_composite(im, ((W - im.width) // 2, (W - im.height) // 2))
        cells.append(cell)
        labs.append("crown_" + k)
    # 흑백(색 없이 같은 회색) 구분 점검: 모두 같은 밝기로
    for key in ("i9", "i11"):
        for t in TAGS:
            cell = Image.new("RGBA", (W, W), PAL[3] + (255,))
            im = paint(out["tags"][t][key], (220, 220, 220))
            cell.alpha_composite(im, ((W - im.width) // 2, (W - im.height) // 2))
            cells.append(cell)
            labs.append(t[:6])
    sh = contact_sheet(cells, labs, scale=8, cols=9, bg=PAL[2] + (255,))
    os.makedirs(os.path.join(ROOT, "out/art"), exist_ok=True)
    p = os.path.join(ROOT, "out/art/job_sheet_3.png")
    sh.save(p)
    print(p)


if __name__ == "__main__":
    sheet()
