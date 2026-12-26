#!/usr/bin/env python3
"""python3 tools/rd/p10_before_after.py snap   → picks_r*.json 의 교체 대상 PNG 를 out/p10_before/ 로 복사
python3 tools/rd/p10_before_after.py sheet  → out/p10_before_after.png (위 줄 전 / 아래 줄 후)"""
import sys, os, json, glob, shutil
from PIL import Image, ImageDraw
root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
bd = os.path.join(root, "out", "p10_before"); os.makedirs(bd, exist_ok=True)
ids = []
for f in sorted(glob.glob(os.path.join(root, "data/rd/picks_r[0-9].json"))):
    ids += [i for i, k in json.load(open(f))["picks"].items() if k >= 0 and i not in ids]
def path(i):
    g = glob.glob(os.path.join(root, "assets", "*", i + ".png"))
    return g[0]
if sys.argv[1] == "snap":
    for i in ids:
        dst = os.path.join(bd, i + ".png")
        if not os.path.exists(dst): shutil.copy(path(i), dst)
    print(len(ids))
else:
    ids = [i for i in ids if os.path.exists(os.path.join(bd, i + ".png"))]
    cols, S = 8, 3; W = 64 * S
    groups = [ids[n:n + cols] for n in range(0, len(ids), cols)]
    sh = Image.new("RGBA", (cols * W, len(groups) * 2 * W), (36, 34, 64, 255)); d = ImageDraw.Draw(sh)
    for g, grp in enumerate(groups):
        for c, i in enumerate(grp):
            for r, p in enumerate((os.path.join(bd, i + ".png"), path(i))):
                im = Image.open(p).convert("RGBA").resize((W, W), Image.NEAREST)
                sh.alpha_composite(im, (c * W, (g * 2 + r) * W))
            d.text((c * W + 2, g * 2 * W + 2), i[:14], fill=(255, 255, 0, 255))
    sh.convert("RGB").save(os.path.join(root, "out", "p10_before_after.png")); print("ok", len(ids))
