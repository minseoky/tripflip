#!/usr/bin/env python3
"""INTRO4B 진단(임시): 추출한 러프 프레임(out/intro4b/frames/f_NNNN.png)으로 컨택트 시트·확대 크롭을 만든다.
usage:
  python3 tools/intro3d/_4b_sheet.py sheet <out.png> <f0> <f1> <step> [--cols 6] [--cell 320]
  python3 tools/intro3d/_4b_sheet.py crop <out.png> <frame> <x0> <y0> <x1> <y1> [--scale 4]   # 960×540 좌표
  python3 tools/intro3d/_4b_sheet.py pair <out.png> <fA> <fB> [--scale 1]                      # 두 프레임 나란히(경계 비교)
  python3 tools/intro3d/_4b_sheet.py mad <f0> <f1>                                              # 프레임 간 MAD(0..255) 표
"""
import sys, os
from PIL import Image, ImageDraw, ImageFont
import numpy as np

FR = 'out/intro4b/frames'
def fpath(f): return f'{FR}/f_{f:04d}.png'
def load(f): return Image.open(fpath(f)).convert('RGB')
FONT = ImageFont.load_default()

def label(im, text):
    d = ImageDraw.Draw(im)
    d.rectangle([0, 0, 8 + 6 * len(text), 12], fill=(0, 0, 0))
    d.text((2, 0), text, fill=(255, 255, 0), font=FONT)
    return im

def sheet(out, f0, f1, step, cols=6, cell=320):
    fs = list(range(f0, f1 + 1, step))
    rows = (len(fs) + cols - 1) // cols
    ch = cell * 9 // 16
    S = Image.new('RGB', (cols * cell, rows * ch), (20, 20, 20))
    for i, f in enumerate(fs):
        im = load(f).resize((cell, ch), Image.NEAREST)
        label(im, f'f{f} {f/30:.2f}s')
        S.paste(im, ((i % cols) * cell, (i // cols) * ch))
    S.save(out)
    print(out, S.size)

def crop(out, f, x0, y0, x1, y1, scale=4):
    im = load(f).crop((x0, y0, x1, y1))
    im = im.resize((im.width * scale, im.height * scale), Image.NEAREST)
    label(im, f'f{f} crop {x0},{y0}-{x1},{y1} x{scale}')
    im.save(out)
    print(out, im.size)

def pair(out, fa, fb, scale=1):
    a, b = load(fa), load(fb)
    if scale != 1:
        a = a.resize((a.width * scale, a.height * scale), Image.NEAREST); b = b.resize((b.width * scale, b.height * scale), Image.NEAREST)
    S = Image.new('RGB', (a.width * 2 + 8, a.height), (255, 0, 0))
    S.paste(label(a, f'f{fa}'), (0, 0)); S.paste(label(b, f'f{fb}'), (a.width + 8, 0))
    S.save(out); print(out, S.size)

def mad(f0, f1):
    prev = None
    for f in range(f0, f1 + 1):
        a = np.asarray(load(f), dtype=np.float32)
        if prev is not None:
            print(f, round(float(np.abs(a - prev).mean()), 2))
        prev = a

if __name__ == '__main__':
    cmd = sys.argv[1]; a = sys.argv[2:]
    kw = {}
    for k in ('--cols', '--cell', '--scale'):
        if k in a:
            i = a.index(k); kw[k[2:]] = int(a[i + 1]); del a[i:i + 2]
    if cmd == 'sheet': sheet(a[0], int(a[1]), int(a[2]), int(a[3]), **kw)
    elif cmd == 'crop': crop(a[0], int(a[1]), int(a[2]), int(a[3]), int(a[4]), int(a[5]), **kw)
    elif cmd == 'pair': pair(a[0], int(a[1]), int(a[2]), **kw)
    elif cmd == 'mad': mad(int(a[0]), int(a[1]))
