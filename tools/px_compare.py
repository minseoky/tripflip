"""PX: 기존 배경(assets/bg_legacy) vs pixelcore 후보(assets/bg_px_candidates/<slug>) 비교 시트.

    python3 tools/px_compare.py <slug> [<candidate_dir>] [<legacy_dir>]
→ out/px/compare_<slug>.png  (1280×720: 왼쪽 기존 / 오른쪽 pixelcore, 위: 전투 레이아웃 목업, 아래: 배경만)
"""
import json
import os
import sys
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "sprites"))
sys.path.insert(0, os.path.join(HERE, "sprites", "bg"))
import bglib as B  # noqa: E402
import bgmock as M  # noqa: E402
import cyclepreview as CP  # noqa: E402

ROOT = B.ROOT


def legacy_rgb(slug, d):
    CP.BGDIR = d
    meta, layers = CP.load(slug)
    return B.to_rgb(CP.render(meta, layers, 0.0, reduce_fx=True))


def cand_rgb(slug, d):
    meta = json.load(open(os.path.join(ROOT, "assets", "bg", "bg_%s.json" % slug), encoding="utf-8"))
    meta["layers"] = [{"file": "bg_%s_%s.png" % (slug, n)} for n in ("far", "mid", "near") if os.path.exists(os.path.join(d, "bg_%s_%s.png" % (slug, n)))]
    return B.composite_png(d, meta)


def with_ui(rgb, slug):
    img = Image.fromarray(rgb).convert("RGB")
    if slug in M.BATTLE_SETS:
        M.overlay(img)
    return img


def main():
    slug = sys.argv[1]
    cand = sys.argv[2] if len(sys.argv) > 2 else os.path.join(ROOT, "assets", "bg_px_candidates", slug)
    leg = sys.argv[3] if len(sys.argv) > 3 else os.path.join(ROOT, "assets", "bg_legacy")
    a, b = legacy_rgb(slug, leg), cand_rgb(slug, cand)
    sheet = Image.new("RGB", (1280, 720))
    for col, rgb in enumerate((a, b)):
        sheet.paste(with_ui(rgb, slug), (col * 640, 0))
        sheet.paste(Image.fromarray(rgb), (col * 640, 360))
    os.makedirs(os.path.join(ROOT, "out", "px"), exist_ok=True)
    p = os.path.join(ROOT, "out", "px", "compare_%s.png" % slug)
    sheet.save(p)
    print(p)


if __name__ == "__main__":
    main()
