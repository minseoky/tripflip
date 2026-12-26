#!/usr/bin/env python3
"""개선 전/후 비교: 같은 원본을 '이전 설정'(k-means·다수결·평활 없음, 셀 최빈색, merge 7) 과 현재 프로필로 처리해
스펙클 지수·영역 평탄도를 표로 내고, 위(전)/아래(후) 비교 시트를 만든다.

사용: python3 tools/pixelize/compare.py --out out/px2 --sheet out/px2_sheet.png --compare out/px_compare.png raw1.png ...
프로필은 파일명(…_<boss|enemy|card|portrait|icon|bg>_…)에서 고른다.
"""
import argparse
import os
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pixelize as px  # noqa: E402
import score as sc  # noqa: E402
import sheet  # noqa: E402

OLD = dict(kmeans=0, merge=7.0, major=0, cell="mode", smooth=0)
PROFILE_OF = {"boss": "boss", "enemy": "enemy", "card": "card", "portrait": "portrait", "icon": "icon", "bg": "bg"}


def profile_for(name):
    for part in os.path.basename(name).split("_"):
        if part in PROFILE_OF:
            return PROFILE_OF[part]
    raise ValueError("프로필을 파일명에서 알 수 없다: " + name)


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("files", nargs="+")
    ap.add_argument("--out", required=True)
    ap.add_argument("--sheet")
    ap.add_argument("--compare")
    ap.add_argument("--scale", type=int, default=3)
    a = ap.parse_args(argv)
    os.makedirs(a.out, exist_ok=True)
    olds, news, rows = [], [], []
    for f in a.files:
        prof = profile_for(f)
        stem = os.path.basename(f).replace("_0.png", "").replace(".png", "")
        img = Image.open(f)
        new, _ = px.pixelize_image(img, prof)
        old, _ = px.pixelize_image(img, prof, bg="none" if prof == "portrait" else None, **OLD)
        pn, po = os.path.join(a.out, stem + ".png"), os.path.join(a.out, "old_" + stem + ".png")
        new.save(pn, optimize=True)
        old.save(po, optimize=True)
        news.append(pn)
        olds.append(po)
        sn, so = (sc.score_image(i, occupancy=False) for i in (new, old))
        rows.append((stem, so["speckle"], sn["speckle"], so["mean_region"], sn["mean_region"]))
    print("%-34s %8s %8s %9s %9s" % ("asset", "spk_old", "spk_new", "reg_old", "reg_new"))
    for r in rows:
        print("%-34s %8.4f %8.4f %9.1f %9.1f" % r)
    m = np.mean([r[1:] for r in rows], 0)
    print("%-34s %8.4f %8.4f %9.1f %9.1f" % (("MEAN",) + tuple(m)))
    cols = len(news)
    if a.sheet:
        sheet.main([a.sheet] + news + ["--scale", str(a.scale), "--cols", "6"])
    if a.compare:
        order = []
        for i in range(0, cols, 6):   # 6장마다 위 줄=이전, 아래 줄=개선
            order += olds[i:i + 6] + news[i:i + 6]
        sheet.main([a.compare] + order + ["--scale", str(a.scale), "--cols", "6"])
    return 0


if __name__ == "__main__":
    sys.exit(main())
