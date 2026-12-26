#!/usr/bin/env python3
"""여러 PNG 를 정수배 확대 + 파일명 라벨로 한 장의 contact sheet 로 만든다(사람이 눈으로 선별).

사용: python3 tools/pixelize/sheet.py out.png a.png b.png ... [--scale 4] [--cols 6]
"""
import argparse
import os
import sys

from PIL import Image, ImageDraw, ImageFont


def _font(size):
    try:
        return ImageFont.load_default(size=size)
    except TypeError:  # 구버전 Pillow
        return ImageFont.load_default()


def make_sheet(paths, scale=4, cols=6, labels=None, pad=6, label_h=14):
    imgs = [Image.open(p).convert("RGBA") for p in paths]
    labels = labels or [os.path.splitext(os.path.basename(p))[0] for p in paths]
    cw = max(i.width for i in imgs) * scale
    ch = max(i.height for i in imgs) * scale
    cols = max(1, min(cols, len(imgs)))
    rows = -(-len(imgs) // cols)
    W = cols * (cw + pad) + pad
    H = rows * (ch + label_h + pad) + pad
    sheet = Image.new("RGBA", (W, H), (38, 43, 68, 255))
    d = ImageDraw.Draw(sheet)
    font = _font(11)
    for n, (im, lab) in enumerate(zip(imgs, labels)):
        x = pad + (n % cols) * (cw + pad)
        y = pad + (n // cols) * (ch + label_h + pad)
        big = im.resize((im.width * scale, im.height * scale), Image.NEAREST)
        tile = Image.new("RGBA", (cw, ch))
        td = ImageDraw.Draw(tile)
        sq = 8 * max(1, scale // 2)
        for ty in range(0, ch, sq):          # 투명 영역 확인용 체크무늬
            for tx in range(0, cw, sq):
                c = (58, 66, 90, 255) if ((tx // sq) + (ty // sq)) % 2 else (48, 54, 78, 255)
                td.rectangle([tx, ty, tx + sq - 1, ty + sq - 1], fill=c)
        tile.alpha_composite(big, ((cw - big.width) // 2, (ch - big.height) // 2))
        sheet.paste(tile, (x, y))
        d.text((x, y + ch + 1), lab[:max(8, cw // 6)], fill=(192, 203, 220, 255), font=font)
    return sheet.convert("RGB")


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("output")
    ap.add_argument("files", nargs="+")
    ap.add_argument("--scale", type=int, default=4)
    ap.add_argument("--cols", type=int, default=6)
    a = ap.parse_args(argv)
    make_sheet(a.files, a.scale, a.cols).save(a.output)
    print(a.output)
    return 0


if __name__ == "__main__":
    sys.exit(main())
