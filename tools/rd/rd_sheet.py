#!/usr/bin/env python3
"""RD 결과 접촉 시트. python3 tools/rd/rd_sheet.py <prefix glob> <out.png> [--scale 4] [--bg 50,50,80]"""
import argparse, glob, os, re
from PIL import Image, ImageDraw
ap = argparse.ArgumentParser(); ap.add_argument("pattern"); ap.add_argument("out"); ap.add_argument("--scale", type=int, default=4)
ap.add_argument("--dir", default="assets_raw/rd"); a = ap.parse_args()
fs = sorted(glob.glob(os.path.join(a.dir, a.pattern + "_*.png")))
groups = {}
for f in fs:
    m = re.match(r"(.*)_(\d+)\.png$", os.path.basename(f)); groups.setdefault(m.group(1), []).append((int(m.group(2)), f))
cell = 64 * a.scale + 4
ncol = max(len(v) for v in groups.values()); rows = len(groups)
sh = Image.new("RGB", (100 + ncol * cell, rows * cell), (52, 56, 88)); d = ImageDraw.Draw(sh)
for y, (g, lst) in enumerate(sorted(groups.items())):
    d.text((2, y * cell + 2), g[-16:], fill=(255, 255, 0))
    for i, f in sorted(lst):
        im = Image.open(f).convert("RGBA").resize((64 * a.scale,) * 2, Image.NEAREST)
        sh.paste(im, (100 + i * cell, y * cell), im); d.text((102 + i * cell, y * cell + 2), str(i), fill=(255, 80, 80))
sh.save(a.out); print(sh.size)
