#!/usr/bin/env python3
"""detail vs flat 비교 시트: 원본 | detail | flat (정수배 확대, 행=입력).
사용: python3 tools/pixelize/flat_sheet.py sheet.png --profile enemy [--scale 6] [--set k=12,sigma=8] files...
      --crop-head 면 전신 마스터에서 머리+어깨 초상화(portrait)로 만든다."""
import argparse
import os
import sys

from PIL import Image, ImageDraw

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import detail as dt  # noqa: E402
import flat  # noqa: E402
import pixelize as px  # noqa: E402

BG = (44, 44, 60)


def _checker_bg(size, cell=4):
    im = Image.new("RGB", size, BG)
    d = ImageDraw.Draw(im)
    for y in range(0, size[1], cell):
        for x in range(0, size[0], cell):
            if (x // cell + y // cell) % 2:
                d.rectangle([x, y, x + cell - 1, y + cell - 1], fill=(56, 56, 76))
    return im


def render(img, profile, crop_head=False, params=None):
    """(detail 결과, flat 결과) RGBA."""
    prof = dict(px.PROFILES[profile])
    src = img
    if crop_head:
        src = flat.head_crop(img, params)
        prof.update(foot=None, face_rows=0.75, cut_bottom=True)
    return dt.process_detail(src, prof, None, None), flat.process_flat(src, prof, None, params)


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("sheet")
    ap.add_argument("files", nargs="+")
    ap.add_argument("--profile", required=True)
    ap.add_argument("--scale", type=int, default=6)
    ap.add_argument("--crop-head", action="store_true")
    ap.add_argument("--set", default="", help="flat 파라미터 k=12,sigma=8")
    a = ap.parse_args(argv)
    params = {}
    for kv in filter(None, a.set.split(",")):
        k, v = kv.split("=")
        params[k] = float(v) if "." in v else int(v)
    size = tuple(px.PROFILES[a.profile]["size"])
    sw, sh = size[0] * a.scale, size[1] * a.scale
    ref = max(sw, sh)
    rows = []
    for f in a.files:
        img = Image.open(f)
        d, fl = render(img, a.profile, a.crop_head, params)
        im = img.convert("RGB")
        im.thumbnail((ref, ref))
        cells = [im]
        for r in (d, fl):
            c = _checker_bg((sw, sh))
            c.paste(r.resize((sw, sh), Image.NEAREST), (0, 0), r.resize((sw, sh), Image.NEAREST))
            cells.append(c)
        rows.append(cells)
    W = ref + 2 * (sw + 6) + 6
    rh = max(sh, max(c.size[1] for cells in rows for c in cells[:1]))
    H = len(rows) * (rh + 6) + 6
    sheet = Image.new("RGB", (W, H), (20, 20, 28))
    y = 6
    for cells in rows:
        x = 6
        for c, wd in zip(cells, (ref, sw, sw)):
            sheet.paste(c, (x, y))
            x += wd + 6
        y += rh + 6
    sheet.save(a.sheet)
    print(a.sheet, sheet.size)


if __name__ == "__main__":
    main()
