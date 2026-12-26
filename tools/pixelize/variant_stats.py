#!/usr/bin/env python3
"""생성 변형(N0/N2/P0)별 flat·detail 후처리 품질 통계(스펙클·영역 평탄도·고립·색 수). t4 이름 규칙 000_t4_<subject>_<V>_s<seed>_0.png.
사용: python3 tools/pixelize/variant_stats.py [assets_raw/t4] [--json out.json]"""
import argparse
import collections
import glob
import json
import os
import re
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import detail as dt  # noqa: E402
import flat  # noqa: E402
import score as sc  # noqa: E402

PROFILE_OF = (("bg_", "bg"), ("boss_", "boss"), ("card_", "card"), ("enemy_", "enemy"), ("player_", "player"),
              ("elite_", "elite"), ("portrait", "portrait"))


def profile_for(subject):
    for pre, prof in PROFILE_OF:
        if subject.startswith(pre):
            return prof
    return "enemy"


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("dir", nargs="?", default="assets_raw/t4")
    ap.add_argument("--json")
    ap.add_argument("--limit", type=int, default=0, help="변형·모드별 최대 장수(0=전부)")
    a = ap.parse_args(argv)
    rows = collections.defaultdict(list)
    for f in sorted(glob.glob(os.path.join(a.dir, "000_t4_*_0.png"))):
        m = re.match(r"000_t4_(.+)_(N0|N2|P0)_s(\d+)_0\.png", os.path.basename(f))
        if not m:
            continue
        subj, var, seed = m.groups()
        prof = profile_for(subj)
        img = Image.open(f)
        for mode, fn in (("flat", flat.pixelize_flat), ("detail", dt.pixelize_detail)):
            try:
                out, info = fn(img, prof)
            except ValueError:
                continue
            s = sc.score_image(out, occupancy=prof not in ("bg", "card"))
            sp, region = sc.speckle_metrics(*_keys(out))
            rows[(var, mode)].append(dict(subject=subj, seed=int(seed), profile=prof, total=s["total"], speckle=sp,
                                          region=region, iso=int(info["isolated_after"]), colors=int(info["colors"])))
    res = {}
    for (var, mode), lst in sorted(rows.items()):
        res["%s/%s" % (var, mode)] = dict(n=len(lst), **{k: round(float(np.mean([r[k] for r in lst])), 4)
                                                          for k in ("total", "speckle", "region", "iso", "colors")})
        print(var, mode, res["%s/%s" % (var, mode)])
    if a.json:
        json.dump(dict(summary=res, rows={"%s/%s" % k: v for k, v in rows.items()}), open(a.json, "w"), ensure_ascii=False, indent=1)


def _keys(out):
    rgba = np.asarray(out.convert("RGBA"))
    return sc._pack(rgba[..., :3]), rgba[..., 3] >= 128


if __name__ == "__main__":
    main()
