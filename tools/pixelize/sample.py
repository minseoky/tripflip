#!/usr/bin/env python3
"""대표 시험 원본에 정본 프로필(trip32)을 적용해 out/px3/ 와 시트를 만든다(눈으로 확인용).

사용: python3 tools/pixelize/sample.py [--out out/px3] [--sheet out/px3_sheet.png]
"""
import argparse
import os
import sys
import time

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import pixelize as px  # noqa: E402
import score as sc  # noqa: E402
import sheet  # noqa: E402

RAW = os.path.join(px.ROOT, "assets_raw")
SAMPLES = [
    ("test2/test2_boss_deepone_C_s303_0.png", "boss"),
    ("test2/test2_enemy_slime_C_s303_0.png", "enemy"),
    ("test2/test2_enemy_suit_C_s303_0.png", "enemy"),
    ("test2/test2_card_globe_C_s303_0.png", "card"),
    ("test2/test2_portrait_C_s303_0.png", "portrait"),
    ("test2/test2_enemy_suit_A_s303_0.png", "elite"),
    ("test2/test2_card_globe_A_s404_0.png", "card"),
    ("test2/test2_portrait_A_s404_0.png", "portrait"),
    ("test1/test1_boss_deepone_w10_s101_0.png", "boss"),
    ("test1/test1_enemy_slime_w10_s202_0.png", "enemy"),
    ("test1/test1_portrait_w10_s101_0.png", "portrait"),
    ("test1/test1_card_globe_w10_s101_0.png", "card"),
]


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=os.path.join(px.ROOT, "out", "px3"))
    ap.add_argument("--sheet", default=os.path.join(px.ROOT, "out", "px3_sheet.png"))
    ap.add_argument("--scale", type=int, default=4)
    a = ap.parse_args(argv)
    os.makedirs(a.out, exist_ok=True)
    pal = px.load_palette()
    paths, labels = [], []
    for rel, prof in SAMPLES:
        t = time.time()
        name = os.path.basename(rel).replace("_0.png", "")
        out, info = px.pixelize_image(Image.open(os.path.join(RAW, rel)), prof, palette=pal)
        p = os.path.join(a.out, "%s__%s.png" % (name, prof))
        out.save(p, optimize=True)
        s = sc.score_image(out, palette=pal)
        print("%-34s %-8s %5.1f colors=%2d neon=%.2f outline=%s foot=%s %s (%.1fs)" % (
            name, prof, s["total"], info["colors"], info["neon_ratio"], info["outline"],
            info.get("foot_actual"), info["warnings"], time.time() - t))
        paths.append(p)
        labels.append("%s %s" % (prof, name.replace("test", "t")[:26]))
    sheet.make_sheet(paths, a.scale, 4, labels=labels).save(a.sheet)
    print(a.sheet)
    return 0


if __name__ == "__main__":
    sys.exit(main())
