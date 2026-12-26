#!/usr/bin/env python3
"""고르기용 접촉 시트: 행=에셋, 열=후보(0~n-1). python3 tools/rd/pick_sheets.py <이름> <id 접두어(쉼표)> [--rows 6] [--scale 3] [--dir assets_raw/rd] [--suffix @r1] [--blind]
→ out/rd_pick/<이름>_<쪽>.png , 같은 폴더에 <이름>_<쪽>.txt (행 순서의 에셋 id). --blind 는 행 머리 라벨을 생략(블라인드 인식 테스트, ART_BIBLE §4.6.3; id 는 .txt 에만)."""
import argparse, glob, os, re
from PIL import Image, ImageDraw
ap = argparse.ArgumentParser(); ap.add_argument("name"); ap.add_argument("prefixes"); ap.add_argument("--rows", type=int, default=6)
ap.add_argument("--scale", type=int, default=3); ap.add_argument("--dir", default="assets_raw/rd"); ap.add_argument("--suffix", default="")
ap.add_argument("--out", default="out/rd_pick"); ap.add_argument("--blind", action="store_true"); a = ap.parse_args()
os.chdir(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
pre = a.prefixes.split(",")
groups = {}
for f in glob.glob(os.path.join(a.dir, "*.png")):
    b = os.path.basename(f)
    m = re.match(r"(.+?)(@r\d+)?_(\d+)\.png$", b)
    if not m or (m.group(2) or "") != a.suffix: continue
    if not any(m.group(1).startswith(p) for p in pre): continue
    groups.setdefault(m.group(1), []).append((int(m.group(3)), f))
ids = sorted(groups); os.makedirs(a.out, exist_ok=True)
S = 64 * a.scale + 6
for pg in range(0, len(ids), a.rows):
    chunk = ids[pg:pg + a.rows]; ncol = max(len(groups[i]) for i in chunk)
    sh = Image.new("RGB", (150 + ncol * S, len(chunk) * S), (52, 56, 88)); d = ImageDraw.Draw(sh)
    for y, i in enumerate(chunk):
        d.text((3, y * S + 3), ("#%d" % (pg + y)) if a.blind else i[:24], fill=(255, 255, 0))
        for k, f in sorted(groups[i]):
            im = Image.open(f).convert("RGBA").resize((64 * a.scale,) * 2, Image.NEAREST)
            sh.paste(im, (150 + k * S, y * S + 2), im); d.text((152 + k * S, y * S + 3), str(k), fill=(255, 70, 70))
    n = pg // a.rows + 1
    sh.save(os.path.join(a.out, "%s_%d.png" % (a.name, n)))
    open(os.path.join(a.out, "%s_%d.txt" % (a.name, n)), "w").write("\n".join(chunk))
print(len(ids), "assets,", (len(ids) + a.rows - 1) // a.rows, "sheets")
