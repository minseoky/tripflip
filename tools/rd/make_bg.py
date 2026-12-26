#!/usr/bin/env python3
"""RD 64x64 장면 → 640x360 전투 배경 합성 (보간·블러·새 색 없음, 모든 색은 trip32 램프 안).

사용: python3 tools/rd/make_bg.py [--compare out/rd_bg_compare.png] [--mock out/rd_bg_mock.png] [--no-write]
후보: A(x5 중앙+반사 날개) / B(x6 크롭+반사 날개) / C(원경 x10 어둡게 + 중앙 x5 층 합성).
공통: 비네팅·정숙 영역(하단 중앙 최빈색 평탄화+어둡게)을 Bayer 디더로 램프 한 단계씩 적용.
"""
import argparse
import json
import os
import sys

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
sys.path.insert(0, os.path.join(ROOT, "tools", "pixelize"))
from pixelize import load_palette, load_ramps  # noqa: E402

W, H = 640, 360
MIRROR_MAX = 40
SCENES = ["ch1", "ch2", "ch3", "ch4", "ch5", "final", "title"]
# 장면별 채택 후보(out/rd_bg_compare.png 를 눈으로 비교해 선택)
CHOICE = {n: ("T" if n == "title" else "B") for n in SCENES}
BAYER = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]) / 16.0 + 1 / 32

PAL = load_palette()
_R = load_ramps()
RAMP_OF = {}   # 팔레트 인덱스 → (램프, 위치)
for _k, _name in _R["primary"].items():
    _r = _R["ramps"][_name]
    RAMP_OF[int(_k)] = (_r, _r.index(int(_k)) if int(_k) in _r else 0)


def to_idx(rgb):
    flat = rgb.reshape(-1, 3).astype(int)
    d = ((flat[:, None, :] - PAL[None].astype(int)) ** 2).sum(-1)
    return d.argmin(1).reshape(rgb.shape[:2])


def load_scene(name):
    im = Image.open(os.path.join(ROOT, "assets_raw", "rd_bg", ("bg_%s.png" % name) if name == "title" else ("bg_battle_%s.png" % name))).convert("RGB")
    return to_idx(np.array(im))


def shift_table(n):
    """각 팔레트 인덱스를 자기 램프에서 n단계(+밝게/-어둡게) 옮긴 인덱스."""
    t = np.arange(len(PAL))
    for i, (r, pos) in RAMP_OF.items():
        t[i] = r[min(max(pos + n, 0), len(r) - 1)]
    return t


SHIFT = {n: shift_table(n) for n in range(-3, 4)}


def bayer(h, w):
    return np.tile(BAYER, (h // 4 + 1, w // 4 + 1))[:h, :w]


def dither_shift(idx, level):
    """level(float, 0=그대로, 1.5=1.5단계 어둡게) 을 Bayer 로 정수 단계로 분배."""
    h, w = idx.shape
    base = np.floor(level).astype(int)
    frac = level - base
    n = np.minimum(base + (frac > bayer(h, w)).astype(int), 3)
    out = idx.copy()
    for k in range(1, 4):
        m = n == k
        out[m] = SHIFT[-k][idx[m]]
    return out


def up(idx, k):
    return np.repeat(np.repeat(idx, k, 0), k, 1)


def mirror_wings(center, left, right):
    """center(h,w) 양옆에 가장자리 열을 반사해 left/right 폭만큼 이어 붙임."""
    # 가장자리에서 MIRROR_MAX px 까지만 반사, 그 너머는 그 열을 늘려 채움(중앙 피사체 복제 방지)
    li = np.minimum(np.arange(left), MIRROR_MAX)[::-1]
    ri = np.minimum(np.arange(right), MIRROR_MAX)
    l = center[:, li]
    r = center[:, center.shape[1] - 1 - ri]
    return np.concatenate([l, center, r], 1)


def vignette_level(h, w, x0, x1, strength=2.6):
    """중앙 구간 [x0,x1] 밖(날개)으로 갈수록 어두워짐 + 가장자리 약한 상하 비네팅."""
    x = np.arange(w)[None, :].repeat(h, 0).astype(float)
    wing = np.where(x < x0, (x0 - x) / max(x0, 1), np.where(x > x1, (x - x1) / max(w - x1, 1), 0.0))
    y = np.arange(h)[:, None].repeat(w, 1).astype(float)
    ed = np.abs(y - h / 2) / (h / 2)
    return strength * wing ** 1.3 + 0.5 * np.clip(ed - 0.7, 0, 1) / 0.3


def mode_filter(idx, win):
    """win×win 최빈색(팔레트 인덱스) — 색 선택만 하므로 새 색이 생기지 않는다."""
    h, w = idx.shape
    r = win // 2
    best = np.zeros((h, w), int)
    bestc = np.full((h, w), -1.0)
    for c in np.unique(idx):
        m = (idx == c).astype(np.float64)
        p = np.pad(m, ((r + 1, r), (r + 1, r)))
        cs = p.cumsum(0).cumsum(1)
        s = cs[win:, win:] - cs[:-win, win:] - cs[win:, :-win] + cs[:-win, :-win]
        s = s[:h, :w]
        upd = s > bestc
        best[upd] = c
        bestc[upd] = s[upd]
    return best


def calm(idx):
    """전투 UI 영역: 하단 중앙은 평탄화+어둡게."""
    h, w = idx.shape
    y = np.arange(h)[:, None].repeat(w, 1).astype(float)
    x = np.arange(w)[None, :].repeat(h, 0).astype(float)
    cx = np.clip(1 - np.abs(x - w / 2) / (w * 0.40), 0, 1)
    cy = np.clip((y - h * 0.50) / (h * 0.22), 0, 1)
    wgt = np.clip(cx ** 0.7 * cy * 1.8, 0, 1)
    flat = mode_filter(idx, 41)
    out = np.where(wgt > bayer(h, w), flat, idx)
    return dither_shift(out, np.where(wgt >= 1, 1.0, 1.0 * wgt))


def cand_A(s):
    c = up(s, 5)                                         # 320x320
    c = np.concatenate([np.repeat(c[:1], 40, 0), c], 0)  # 위 40px: 최상단 행 연장
    return mirror_wings(c, 160, 160)


def cand_B(s):
    c = up(s, 6)[12:372]                            # 384x360
    return mirror_wings(c, 128, 128)


def cand_C(s):
    far = up(s, 10)[140:140 + H]                         # 640x360 원경(어둡게)
    far = dither_shift(far, np.full(far.shape, 2.0))
    mid = up(s, 5)
    mid = np.concatenate([np.repeat(mid[:1], 40, 0), mid], 0)  # 320x360
    out = far.copy()
    x0, fe = 160, 40                                     # 중앙 층 좌우 가장자리를 디더로 녹임
    xs = np.arange(320)
    a = np.clip(np.minimum(xs, 319 - xs) / fe, 0, 1)[None, :].repeat(H, 0)
    out[:, x0:x0 + 320] = np.where(a > bayer(H, 320), mid, far[:, x0:x0 + 320])
    return out


def cand_T(s):
    """타이틀: 장면 x5(320x320)를 오른쪽(x=400)·아래에 두고, 위 40px 는 최상단 행, 왼쪽은 첫 열을 늘려 채운다(로고가 놓이는 왼쪽·중앙은 평평)."""
    c = up(s, 5)
    top = np.full((40, c.shape[1]), np.bincount(c[0]).argmax(), c.dtype)   # 위 40px: 최상단 행의 최빈색(하늘) — 등대 끝이 늘어나지 않게
    c = np.concatenate([top, c], 0)                                 # 320x360
    out = np.empty((H, W), c.dtype)
    x0 = 400
    out[:, :x0] = c[:, :1]
    w = min(320, W - x0)
    out[:, x0:x0 + w] = c[:, :w]
    return out


CANDS = {"A": cand_A, "B": cand_B, "C": cand_C, "T": cand_T}
GEOM = {"A": (160, 480), "B": (128, 512), "C": (120, 520), "T": (0, 640)}


def compose(name, cand=None):
    cand = cand or CHOICE[name]
    base = CANDS[cand](load_scene(name))
    assert base.shape == (H, W), base.shape
    x0, x1 = GEOM[cand]
    img = dither_shift(base, vignette_level(H, W, x0, x1) * (0.4 if cand == "C" else 1.0))
    return calm(img)


def to_rgba(idx):
    rgb = PAL[idx]
    return Image.fromarray(np.dstack([rgb, np.full(idx.shape, 255, np.uint8)]), "RGBA")


def update_meta(name):
    p = os.path.join(ROOT, "assets", "bg", ("bg_%s.json" % name) if name == "title" else ("bg_battle_%s.json" % name))
    with open(p, encoding="utf-8") as f:
        m = json.load(f)
    m["source"] = "rd-flow-64"
    m["composite"] = {"tool": "tools/rd/make_bg.py", "candidate": CHOICE[name], "src_size": [64, 64], "size": [W, H]}
    with open(p, "w", encoding="utf-8") as f:
        json.dump(m, f, ensure_ascii=False, indent=1)
        f.write("\n")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--compare")
    ap.add_argument("--mock")
    ap.add_argument("--no-write", action="store_true")
    a = ap.parse_args()
    if a.compare:
        sheet = Image.new("RGBA", (3 * 324, len(SCENES) * 184), (40, 40, 40, 255))
        for r, n in enumerate(SCENES):
            for c, k in enumerate("ABC" if n != "title" else "BCT"):
                sheet.paste(to_rgba(compose(n, k)).resize((320, 180), Image.NEAREST), (c * 324, r * 184))
        os.makedirs(os.path.dirname(a.compare), exist_ok=True)
        sheet.save(a.compare)
    outs = {n: compose(n) for n in SCENES}
    if not a.no_write:
        for n, idx in outs.items():
            to_rgba(idx).save(os.path.join(ROOT, "assets", "bg", ("bg_%s.png" % n) if n == "title" else ("bg_battle_%s.png" % n)))
            update_meta(n)
    if a.mock:
        sheet = Image.new("RGBA", (2 * 640, 3 * 360), (0, 0, 0, 255))
        d = os.path.join(ROOT, "assets", "enemies")
        ens = [Image.open(os.path.join(d, f)).convert("RGBA") for f in sorted(os.listdir(d)) if f.endswith(".png")][:3]
        for i, n in enumerate(SCENES):
            im = to_rgba(outs[n])
            for j, e in enumerate(ens):
                im.alpha_composite(e, (170 + j * 130, 70))
            sheet.paste(im, ((i % 2) * 640, (i // 2) * 360))
        sheet.save(a.mock)


if __name__ == "__main__":
    main()
