#!/usr/bin/env python3
"""detail 모드 검증용 비교 시트: 각 칸 = 왼쪽 원본(축소) | 오른쪽 결과(×scale).

사용: python3 tools/pixelize/detail_sheet.py sheet.png --profile enemy a.png b.png ... [--scale 5] [--cols 3] [--param sat=1.3 ...]
"""
import argparse
import os
import sys

from PIL import Image, ImageDraw

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import detail  # noqa: E402
import pixelize as px  # noqa: E402


def make(paths, profile, scale, cols, params):
    prof = px.PROFILES[profile]
    tw, th = prof["size"]
    cw, ch = tw * scale, th * scale
    cells = []
    for p in paths:
        img = Image.open(p)
        out = detail.process_detail(img, profile, None, params)
        left = img.convert("RGB").copy()
        left.thumbnail((ch * 1, ch))
        tile = Image.new("RGBA", (left.width + cw + 8, ch + 14), (38, 43, 68, 255))
        tile.paste(left, (0, 14))
        big = out.resize((cw, ch), Image.NEAREST)
        bgc = Image.new("RGBA", big.size, (90, 96, 120, 255))
        bgc.alpha_composite(big)
        tile.paste(bgc, (left.width + 8, 14))
        ImageDraw.Draw(tile).text((2, 1), os.path.basename(p)[:44], fill=(255, 255, 255, 255))
        cells.append(tile)
    cols = max(1, min(cols, len(cells)))
    rows = -(-len(cells) // cols)
    W = max(c.width for c in cells)
    H = max(c.height for c in cells)
    sheet = Image.new("RGBA", (cols * (W + 6) + 6, rows * (H + 6) + 6), (20, 22, 36, 255))
    for i, c in enumerate(cells):
        sheet.paste(c, (6 + (i % cols) * (W + 6), 6 + (i // cols) * (H + 6)))
    return sheet


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("sheet")
    ap.add_argument("files", nargs="+")
    ap.add_argument("--profile", required=True)
    ap.add_argument("--scale", type=int, default=5)
    ap.add_argument("--cols", type=int, default=3)
    ap.add_argument("--param", action="append", default=[], help="k=v (sat, con, sharp, tol, k, salient ...)")
    ap.add_argument("--variant", action="append", default=[], help="k=v,k=v 묶음 — 여러 번 주면 세로로 쌓아 비교")
    a = ap.parse_args(argv)
    base = {k: float(v) for k, v in (s.split("=") for s in a.param)}
    variants = [dict(base, **{k: float(v) for k, v in (s.split("=") for s in var.split(",") if s)})
                for var in a.variant] or [base]
    sheets = [make(a.files, a.profile, a.scale, a.cols, v).convert("RGB") for v in variants]
    out = Image.new("RGB", (max(s.width for s in sheets), sum(s.height for s in sheets)))
    y = 0
    for s in sheets:
        out.paste(s, (0, y))
        y += s.height
    out.save(a.sheet)
    return 0


if __name__ == "__main__":
    sys.exit(main())
