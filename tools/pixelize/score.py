#!/usr/bin/env python3
"""후처리된 픽셀아트 PNG 자동 점수화 (0~100). 여러 장 중 상위 N 선택.

사용: python3 tools/pixelize/score.py a.png b.png ... [--top N] [--json]
지표(각 0~1, 가중합): 고립 픽셀(.30) · 가장자리(.25) · 점유율(.20) · 색 수(.15) · 팔레트 적합(.10)
"""
import argparse
import json
import os
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pixelize as px  # noqa: E402

WEIGHTS = dict(isolated=0.30, edge=0.25, occupancy=0.20, colors=0.15, palette=0.10)


def _pack(rgb):
    rgb = rgb.astype(np.int64)
    return (rgb[..., 0] << 16) | (rgb[..., 1] << 8) | rgb[..., 2]


def _isolated_count(keys, opaque):
    base = np.where(opaque, keys, -1)
    same = sum((px._shift(base, dy, dx, -1) == base).astype(int) for dy, dx in px.NB8)
    return int((opaque & (same <= 1)).sum())


def speckle_metrics(keys, opaque):
    """스펙클 지수: 4방향 이웃이 모두 다른 색(또는 투명·프레임 밖)인 불투명 픽셀 비율.
    영역 평탄도: 같은 색 4-연결 성분의 평균 면적(클수록 평탄)."""
    base = np.where(opaque, keys, -1)
    alone = np.ones(base.shape, bool)
    for dy, dx in px.NB4:
        alone &= px._shift(base, dy, dx, -2) != base
    n = int(opaque.sum())
    lab, areas = px._label(base, False)
    first = np.unique(lab.ravel(), return_index=True)[1]
    op_areas = areas[opaque.ravel()[first]]
    return float((alone & opaque).sum()) / max(n, 1), float(op_areas.mean()) if op_areas.size else 0.0


def score_image(img, palette=None, occupancy=True):
    """반환 dict: 지표(0~1) + total(0~100) + 원시 수치."""
    rgba = np.asarray(img.convert("RGBA"))
    a = rgba[..., 3]
    opaque = a >= 128
    n_op = int(opaque.sum())
    h, w = opaque.shape
    res = dict(opaque_px=n_op)
    if n_op == 0:
        res.update({k: 0.0 for k in WEIGHTS}, total=0.0)
        return res
    keys = _pack(rgba[..., :3])
    n_col = len(np.unique(keys[opaque]))

    iso = _isolated_count(keys, opaque)
    s_iso = float(np.exp(-30 * iso / n_op))

    # 가장자리: 뾰족한 돌기·떠다니는 조각·작은 구멍·반투명·끊긴 외곽선
    nonbinary = float(((a > 0) & (a < 255)).sum()) / n_op
    boundary = opaque & ~px._all_nb_alpha(opaque)
    perim = max(int(boundary.sum()), 1)
    nb_op = sum(px._shift(opaque, dy, dx, False).astype(int) for dy, dx in px.NB4)
    spurs = int((boundary & (nb_op <= 1)).sum())
    lab, areas = px._label(opaque.astype(np.int8), True)
    first = np.unique(lab.ravel(), return_index=True)[1]   # 라벨별 첫 픽셀 → 불투명 성분만 고른다
    op_areas = areas[opaque.ravel()[first]]
    frag = int((np.sort(op_areas)[:-1] <= max(4, n_op // 200)).sum()) if op_areas.size > 1 else 0
    tl, tareas = px._label((~opaque).astype(np.int8), False)
    tfirst = np.unique(tl.ravel(), return_index=True)[1]
    border_labels = set(tl[0].tolist() + tl[-1].tolist() + tl[:, 0].tolist() + tl[:, -1].tolist())
    holes = sum(1 for i in np.where(~opaque.ravel()[tfirst])[0]
                if i not in border_labels and tareas[i] <= 3)
    bad = (spurs + 2 * frag + 2 * holes) / perim + 2 * nonbinary
    lum = rgba[..., :3].astype(float) @ np.array([0.299, 0.587, 0.114])
    bl = lum[boundary]
    outline_frac = float((bl <= bl.min() + 20).mean()) if bl.size else 0.0
    if outline_frac > 0.3:
        bad += 0.5 * (1 - outline_frac)
    s_edge = float(np.exp(-3 * bad))

    occ = n_op / (h * w)
    if not occupancy:
        s_occ = 1.0
    else:
        s_occ = 1.0 if 0.15 <= occ <= 0.8 else (occ / 0.15 if occ < 0.15 else max(0.0, (1 - occ) / 0.2))
        if not opaque.all() and (opaque[0].any() or opaque[-1].any()
                                 or opaque[:, 0].any() or opaque[:, -1].any()):
            s_occ *= 0.7  # 프레임에 잘림

    speckle, mean_region = speckle_metrics(keys, opaque)

    s_col = 0.0 if n_col <= 1 else min(1.0, (n_col - 1) / 5.0)
    if n_col > 28:
        s_col = max(0.5, 1 - 0.05 * (n_col - 28))

    pal = px.load_palette() if palette is None else palette
    s_pal = float(np.isin(keys[opaque], _pack(pal)).mean())

    m = dict(isolated=s_iso, edge=s_edge, occupancy=float(s_occ), colors=s_col, palette=s_pal)
    total = 100 * sum(WEIGHTS[k] * m[k] for k in WEIGHTS)
    res.update({k: round(v, 4) for k, v in m.items()}, total=round(total, 2),
               isolated_px=iso, colors_used=n_col, occupancy_ratio=round(occ, 3),
               speckle=round(speckle, 4), mean_region=round(mean_region, 2), spurs=spurs, fragments=frag, holes=holes, outline_frac=round(outline_frac, 3))
    return res


def _local_contrast(L, win=3):
    """밝기 L 에서 win×win 평균을 뺀 값(작은 점·선 같은 국소 대비)."""
    h, w = L.shape
    r = win // 2
    pad = np.pad(L, r, mode="edge")
    mean = sum(pad[dy:dy + h, dx:dx + w] for dy in range(win) for dx in range(win)) / (win * win)
    return L - mean


def detail_preservation(ref_rgb, out_img, hi=12.0, keep=0.5):
    """눈/디테일 보존 지표(0~1): 기준 이미지(출력과 같은 크기로 정렬된 RGB, 양자화 전)에서 국소 대비가 큰(|ΔL|≥hi)
    작은 영역 픽셀 중, 출력에서도 같은 방향의 대비(≥ hi·keep)가 남은 비율. 대비 픽셀이 없으면 1.0.
    ref_rgb: (H,W,3) uint8, out_img: 같은 크기 PIL. 투명 픽셀은 제외."""
    out = np.asarray(out_img.convert("RGBA"))
    ref = np.asarray(ref_rgb)
    if out.shape[:2] != ref.shape[:2]:
        raise ValueError("ref 와 출력 크기가 다르다: %s %s" % (ref.shape, out.shape))
    op = out[..., 3] >= 128
    cr = _local_contrast(px.rgb_to_lab(ref)[..., 0])
    co = _local_contrast(px.rgb_to_lab(out[..., :3])[..., 0])
    sal = op & (np.abs(cr) >= hi)
    if not sal.any():
        return 1.0
    kept = sal & (np.sign(co) == np.sign(cr)) & (np.abs(co) >= hi * keep)
    return float(kept.sum()) / float(sal.sum())


def top_n(paths, n, **kw):
    scored = [(p, score_image(Image.open(p), **kw)) for p in paths]
    scored.sort(key=lambda t: -t[1]["total"])
    return scored[:n]


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("files", nargs="+")
    ap.add_argument("--top", type=int, default=0)
    ap.add_argument("--json", action="store_true")
    ap.add_argument("--no-occupancy", action="store_true", help="배경 등 꽉 찬 이미지")
    a = ap.parse_args(argv)
    rows = top_n(a.files, a.top or len(a.files), occupancy=not a.no_occupancy)
    if a.json:
        print(json.dumps([dict(file=p, **r) for p, r in rows], ensure_ascii=False, indent=1))
    else:
        for p, r in rows:
            print("%6.1f  iso=%.2f edge=%.2f occ=%.2f col=%.2f pal=%.2f  speckle=%.3f region=%.1f (colors=%d iso_px=%d)  %s" % (
                r["total"], r["isolated"], r["edge"], r["occupancy"], r["colors"], r["palette"],
                r.get("speckle", 0), r.get("mean_region", 0), r.get("colors_used", 0), r.get("isolated_px", 0), p))
    return 0


if __name__ == "__main__":
    sys.exit(main())
