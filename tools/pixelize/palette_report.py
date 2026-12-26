#!/usr/bin/env python3
"""캐릭터 참조 팔레트 추출: 이미지의 주요 trip32 색 + 머리·옷·피부 추정(JSON). 탑다운 스프라이트와 색을 비교하는 도구용.

사용: python3 tools/pixelize/palette_report.py master.png [-n 8]
API : dominant_palette(png, n=8) -> {"colors": [{"index","hex","ratio","role"}...], "hair","skin","clothes"}
키잉은 flat 모드와 같은 flood-fill(알파가 있으면 알파). 색은 Lab 최근접 trip32.
"""
import argparse
import json
import os
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import detail as dt  # noqa: E402
import pixelize as px  # noqa: E402


def _is_skin(rgb):
    r, g, b = [float(v) for v in rgb]
    return r > 150 and r >= g > b and (r - b) > 40 and g > 90 and (r - g) < 90


def dominant_palette(png, n=8, palette=None):
    img = Image.open(png) if isinstance(png, (str, os.PathLike)) else png
    pal = px.load_palette() if palette is None else palette
    fg = dt.key_background(img, dict(tol=38.0, edge_mult=1.7, speck=0.002))
    rgb = np.asarray(img.convert("RGB"))
    core = px.erode(px.erode(fg))
    if core.sum() < 20:
        core = fg
    idx = px.nearest_palette(rgb, pal)
    h = fg.shape[0]
    ys, _ = np.where(fg)
    top, bot = ys.min(), ys.max() + 1
    head_band = np.zeros_like(fg)
    head_band[top:top + int(0.4 * (bot - top))] = True
    cnt = np.bincount(idx[core], minlength=len(pal)).astype(float)
    total = max(cnt.sum(), 1.0)
    L = px.rgb_to_lab(pal)[:, 0]
    out = []
    for i in np.argsort(-cnt)[:n]:
        if cnt[i] <= 0:
            break
        out.append(dict(index=int(i), hex="#%02x%02x%02x" % tuple(pal[i]), ratio=round(cnt[i] / total, 4),
                        role="skin" if _is_skin(pal[i]) else "other"))
    res = dict(colors=out)
    skin = [c for c in out if c["role"] == "skin"]
    res["skin"] = skin[0]["hex"] if skin else None
    # 머리: 상단 40% 에서 가장 많은 비피부색(너무 밝은 색 제외하지 않음). 옷: 하단 60% 최다 비피부색.
    def top_in(region, skip):
        c = np.bincount(idx[region & core], minlength=len(pal)).astype(float)
        for i in np.argsort(-c):
            if c[i] <= 0:
                return None
            if "#%02x%02x%02x" % tuple(pal[i]) in skip or _is_skin(pal[i]) or L[i] < 12:
                continue
            return "#%02x%02x%02x" % tuple(pal[i])
        return None
    res["hair"] = top_in(head_band, set())
    res["clothes"] = top_in(~head_band, {res["hair"]})
    for c in out:
        if c["hex"] == res["hair"]:
            c["role"] = "hair"
        elif c["hex"] == res["clothes"]:
            c["role"] = "clothes"
    return res


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("image")
    ap.add_argument("-n", type=int, default=8)
    a = ap.parse_args(argv)
    print(json.dumps(dominant_palette(a.image, a.n), ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
