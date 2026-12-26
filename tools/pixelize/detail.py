#!/usr/bin/env python3
"""디테일 보존 픽셀화(detail 모드): 알파 가중 면적평균 다운스케일 + trip32 Lab 최근접 양자화(상위 K색) + 외곽 1px 선택 아웃라인.

기존 pixelize(다수결 격자·k-means)가 눈·입 같은 작은 디테일을 지우는 문제를 피한다. 원본은 이미 픽셀 일러스트풍이므로
격자를 복원하지 않고, 크게 줄이되 대비·채도를 보정해 눈 윤곽을 살린다. 프로필(profiles.json)의 크기·발 y·색 상한·아웃라인을 따른다.

사용: python3 tools/pixelize/pixelize.py in.png out.png --profile enemy        (기본 --mode detail)
API : process_detail(img, profile, palette=None, params=None) -> RGBA Image
      pixelize_detail(img, profile, palette=None, params=None) -> (P 이미지, info)   # collect 용
"""
import os
import sys

import numpy as np
from PIL import Image, ImageEnhance

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pixelize as px  # noqa: E402

# sat/con: 채도·대비 보정, sharp: 축소 후 3×3 언샤프 세기, tol: 배경 키 RGB 거리, edge_mult: 가장자리 보정 배율,
# alpha_thr: 알파 이진화 임계, lw: Lab 명도 가중, core: 색 샘플링용 전경 침식(px), speck: 부스러기 비율,
# de_keep: 고립점 보존 ΔL, salient: 색 선택 시 대비가 큰 픽셀의 가중, pad: bbox 여백(원본 px)
DEFAULTS = dict(sat=1.25, con=1.15, sharp=0.6, tol=38.0, edge_mult=1.7, alpha_thr=0.4, lw=1.0,
                core=2, speck=0.002, de_keep=35.0, salient=1.0, pad=0)
FULL_KINDS = ("card", "bg", "tile")   # 키잉 없이 전체 프레임을 축소하는 종류


def _params(prof, params):
    p = dict(DEFAULTS)
    p.update(prof.get("detail", {}))
    p.update(params or {})
    return p


# ---------------------------------------------------------------- 배경 키잉
def _spread(reach, cand):
    """행 방향으로 cand 구간 안의 reach 를 구간 전체로 전파."""
    h, w = cand.shape
    flat_c = cand.reshape(-1)
    start = flat_c & ~np.concatenate([[False], flat_c[:-1]])
    start[::w] |= flat_c[::w]            # 행 경계에서 구간 분리
    seg = np.cumsum(start)
    hit = np.bincount(seg[(reach & cand).reshape(-1)], minlength=int(seg[-1]) + 1) > 0
    return (hit[seg] & flat_c).reshape(h, w)


def flood_from_border(cand):
    """cand(True=배경 후보) 중 이미지 테두리와 4-연결된 영역."""
    reach = np.zeros_like(cand)
    reach[0], reach[-1], reach[:, 0], reach[:, -1] = True, True, True, True
    reach &= cand
    while True:
        n = int(reach.sum())
        reach = _spread(reach, cand)
        reach = _spread(np.ascontiguousarray(reach.T), np.ascontiguousarray(cand.T)).T
        if int(reach.sum()) == n:
            return reach


def bg_color(rgb):
    """모서리 4곳 + 변 중앙들의 중앙값."""
    h, w, _ = rgb.shape
    xs = [2, w // 4, w // 2, 3 * w // 4, w - 3]
    ys = [2, h // 4, h // 2, 3 * h // 4, h - 3]
    pts = [rgb[y, x] for y in (2, h - 3) for x in xs] + [rgb[y, x] for x in (2, w - 3) for y in ys]
    return np.median(np.array(pts, np.float32), axis=0)


def _label_small(m):
    """4-연결 성분 라벨(0=배경) — 축소본 전용 파이썬 DFS."""
    h, w = m.shape
    lab = np.zeros((h, w), np.int32)
    n = 0
    for y0, x0 in zip(*np.where(m)):
        if lab[y0, x0]:
            continue
        n += 1
        lab[y0, x0] = n
        stack = [(y0, x0)]
        while stack:
            y, x = stack.pop()
            for dy, dx in px.NB4:
                ny, nx = y + dy, x + dx
                if 0 <= ny < h and 0 <= nx < w and m[ny, nx] and not lab[ny, nx]:
                    lab[ny, nx] = n
                    stack.append((ny, nx))
    return lab


def drop_specks(fg, frac):
    """전체 전경의 frac 미만인 떠 있는 조각(먼지·워터마크) 제거. 큰 성분은 그대로."""
    if frac <= 0 or not fg.any():
        return fg
    s = max(1, min(fg.shape) // 256)
    small = fg[::s, ::s]
    lab = _label_small(small)
    cnt = np.bincount(lab[small], minlength=lab.max() + 1)
    keep = cnt >= max(2.0, frac * small.sum())
    keep[0] = False
    ok = keep[lab]
    if ok[small].all():
        return fg
    big = np.kron(ok, np.ones((s, s), bool))
    out = np.zeros_like(fg)
    out[:big.shape[0], :big.shape[1]] = big[:fg.shape[0], :fg.shape[1]]
    for _ in range(s + 1):
        out = px.dilate(out, True)
    return fg & out


def key_background(img, p):
    """RGBA/RGB → 전경 bool 마스크. 테두리와 연결된 배경색 영역만 제거(피사체 내부의 같은 색은 보존)."""
    if img.mode in ("RGBA", "LA", "P"):
        a = np.asarray(img.convert("RGBA"))[..., 3]
        if (a < 250).any():
            return a >= 128
    rgb = np.asarray(img.convert("RGB")).astype(np.float32)
    d = np.sqrt(((rgb - bg_color(rgb)) ** 2).sum(-1))
    bg = flood_from_border(d <= p["tol"])
    soft = d <= p["tol"] * p["edge_mult"]          # 안티앨리어싱으로 배경과 섞인 가장자리
    for _ in range(2):
        bg |= px.dilate(bg) & soft
    return drop_specks(~bg, p["speck"])


# ---------------------------------------------------------------- 다운스케일
def _box_resize(chans, size):
    """float 채널 리스트 (H,W) → 면적평균으로 size=(w,h) 로 축소한 (h,w,C)."""
    return np.stack([np.asarray(Image.fromarray(c.astype(np.float32), "F").resize(size, Image.BOX)) for c in chans], -1)


def _enhance(rgb_img, p):
    if p["sat"] != 1.0:
        rgb_img = ImageEnhance.Color(rgb_img).enhance(p["sat"])
    if p["con"] != 1.0:
        rgb_img = ImageEnhance.Contrast(rgb_img).enhance(p["con"])
    return rgb_img


def _cover_crop(img, tw, th):
    W, H = img.size
    if W * th > H * tw:
        nw = int(round(H * tw / th))
        return img.crop(((W - nw) // 2, 0, (W - nw) // 2 + nw, H))
    nh = int(round(W * th / tw))
    return img.crop((0, (H - nh) // 2, W, (H - nh) // 2 + nh))


def downscale_subject(rgb_img, fg, size, p):
    """전경 가중 면적평균. 색은 가장자리에서 core px 안쪽만 사용해 배경 번짐(헤일로)을 막는다.
    반환 (색 (h,w,3) float, 전경 비율 (h,w))."""
    core = fg.copy()
    for _ in range(int(p["core"])):
        core = px.erode(core, True)
    arr = np.asarray(rgb_img).astype(np.float32)
    f, c = fg.astype(np.float32), core.astype(np.float32)
    chans = [arr[..., i] * c for i in range(3)] + [c] + [arr[..., i] * f for i in range(3)] + [f]
    r = _box_resize(chans, size)
    cw, fw = r[..., 3:4], r[..., 7:8]
    col = np.where(cw > 1e-4, r[..., 0:3] / np.maximum(cw, 1e-4), r[..., 4:7] / np.maximum(fw, 1e-4))
    return col, r[..., 7]


def unsharp(col, mask, amount):
    """작은 반경(3×3) 언샤프 — 눈 윤곽 보존. 전경 픽셀만 평균에 참여."""
    if amount <= 0:
        return col
    m = mask.astype(np.float32)[..., None]
    h, w = mask.shape
    pad = np.pad(col * m, ((1, 1), (1, 1), (0, 0)), mode="edge")
    pm = np.pad(m, ((1, 1), (1, 1), (0, 0)))
    num = sum(pad[dy:dy + h, dx:dx + w] for dy in range(3) for dx in range(3))
    den = sum(pm[dy:dy + h, dx:dx + w] for dy in range(3) for dx in range(3))
    blur = num / np.maximum(den, 1e-4)
    return np.where(m > 0, np.clip(col + amount * (col - blur), 0, 255), col)


# ---------------------------------------------------------------- 양자화·정리
def quantize(col, mask, palette, k, lw=1.0, salient=0.0):
    """Lab 최근접 → 사용 빈도 상위 k 색만 허용 → 나머지는 k 색 중 최근접. salient>0 이면 이웃과 대비가 큰
    픽셀(눈·하이라이트)이 쓰는 색에 가중치를 더해 작은 디테일 색이 k 제한에서 탈락하지 않게 한다. 반환 인덱스 (h,w)."""
    pl = px.rgb_to_lab(palette)
    pl[:, 0] *= lw
    cl = px.rgb_to_lab(np.clip(col, 0, 255))
    cl[..., 0] *= lw
    d = ((cl[:, :, None, :] - pl[None, None]) ** 2).sum(-1)
    idx = d.argmin(-1)
    if k and mask.any():
        cnt = np.bincount(idx[mask], minlength=len(palette)).astype(np.float64)
        if salient > 0:
            sal = _contrast_mask(cl, mask)
            cnt += salient * np.bincount(idx[sal], minlength=len(palette)) * 2.0
        keep = np.argsort(-cnt, kind="stable")[:k]
        keep = keep[cnt[keep] > 0]
        idx = keep[d[..., keep].argmin(-1)]
    return idx.astype(np.int32)


def _contrast_mask(cl, mask, thr=22.0):
    """이웃(4방향 중 전경)과 Lab 거리가 thr 이상인 전경 픽셀."""
    h, w = mask.shape
    out = np.zeros((h, w), bool)
    for dy, dx in px.NB4:
        nb = np.roll(cl, (dy, dx), axis=(0, 1))
        nm = np.roll(mask, (dy, dx), axis=(0, 1))
        valid = np.ones((h, w), bool)
        if dy: valid[0 if dy > 0 else -1, :] = False
        if dx: valid[:, 0 if dx > 0 else -1] = False
        out |= valid & nm & (np.sqrt(((cl - nb) ** 2).sum(-1)) >= thr)
    return out & mask


def clean(idx, alpha, palette, de_keep):
    """고립 1px 제거(밝기 차 ΔL ≤ de_keep 일 때만 — 눈동자·하이라이트는 보존), 1px 투명 구멍 메우기, 떠 있는 알파 점 제거."""
    L = px.rgb_to_lab(palette)[:, 0]
    idx = idx.copy()
    alpha = alpha.copy()
    nb_a = np.stack([px._shift(alpha, dy, dx, False) for dy, dx in px.NB4])
    hole = ~alpha & nb_a.all(0)
    if hole.any():
        nb_i = np.stack([px._shift(idx, dy, dx, -1) for dy, dx in px.NB4])
        for y, x in zip(*np.where(hole)):
            idx[y, x] = np.bincount(nb_i[:, y, x][nb_i[:, y, x] >= 0]).argmax()
        alpha |= hole
    base = np.where(alpha, idx, -1)
    nb = np.stack([px._shift(base, dy, dx, -2) for dy, dx in px.NB4])
    iso = alpha & (nb == nb[0:1]).all(0) & (nb[0] >= 0) & (nb[0] != idx)
    if iso.any():
        fix = iso & (np.abs(L[idx] - L[np.clip(nb[0], 0, None)]) <= de_keep)
        idx[fix] = nb[0][fix]
    # 8-이웃 중 같은 색이 0~1개뿐인 점(스펙클): 주변 최빈색으로 — 밝기 차가 큰 눈동자·하이라이트는 보존
    for _ in range(2):
        base = np.where(alpha, idx, -1)
        nb8 = np.stack([px._shift(base, dy, dx, -1) for dy, dx in px.NB8])
        cand = alpha & ((nb8 == idx[None]).sum(0) <= 1)
        if not cand.any():
            break
        for y, x in zip(*np.where(cand)):
            v = nb8[:, y, x]
            v = v[v >= 0]
            if len(v) < 3:
                continue
            c = np.bincount(v).argmax()
            if (v == c).sum() >= 3 and abs(L[idx[y, x]] - L[c]) <= de_keep:
                idx[y, x] = c
    lonely = alpha & (sum(px._shift(alpha, dy, dx, False).astype(int) for dy, dx in px.NB4) == 0)
    return idx, alpha & ~lonely


# ---------------------------------------------------------------- 메인
def _profile(profile):
    return px.PROFILES[profile] if isinstance(profile, str) else profile


def _load_pal(palette):
    if palette is None:
        return px.load_palette()
    return px.load_palette(palette) if isinstance(palette, str) else np.asarray(palette, np.uint8)


def run_detail(img, profile, palette=None, params=None):
    """→ (idx, alpha, info). idx 는 팔레트 인덱스(h,w), alpha 는 bool."""
    prof = _profile(profile)
    p = _params(prof, params)
    palette = _load_pal(palette)
    tw, th = prof["size"]
    k = int(p.get("k") or prof.get("max_colors") or 0)
    full = prof.get("kind") in FULL_KINDS or prof.get("bg") == "none"
    rgb = img.convert("RGB")
    info = dict(mode="detail", size=[tw, th], k=k, sat=p["sat"], con=p["con"], sharp=p["sharp"])

    if full:
        rgb = _enhance(_cover_crop(rgb, tw, th), p)
        col = _box_resize([np.asarray(rgb)[..., i] for i in range(3)], (tw, th))
        alpha = np.ones((th, tw), bool)
        col = unsharp(col, alpha, p["sharp"])
        idx = quantize(col, alpha, palette, k, p["lw"], p["salient"])
        info.update(outline="none", fit="cover", _ref=np.clip(col, 0, 255).astype(np.uint8))
        return idx, alpha, info

    fg = key_background(img, p)
    if not fg.any():
        raise ValueError("피사체를 찾지 못했다(배경 제거 후 비어 있음)")
    ys, xs = np.where(fg)
    pad = int(p["pad"])
    x0, x1 = max(0, xs.min() - pad), min(fg.shape[1], xs.max() + 1 + pad)
    y0, y1 = max(0, ys.min() - pad), min(fg.shape[0], ys.max() + 1 + pad)
    rgb = _enhance(rgb.crop((x0, y0, x1, y1)), p)
    fg = fg[y0:y1, x0:x1]
    w, h = rgb.size
    outline = bool(prof.get("outline", True))
    ring = 1 if outline else 0
    foot = prof.get("foot")
    max_w = tw - 2 * ring
    # 발 y(foot) = 아웃라인 포함 맨 아랫줄. 몸통은 ring..foot-ring 줄
    max_h = (foot - 2 * ring + 1) if foot is not None else th - 2 * ring
    s = min(max_w / w, max_h / h)
    nw, nh = max(1, min(max_w, round(w * s))), max(1, min(max_h, round(h * s)))
    col, a = downscale_subject(rgb, fg, (nw, nh), p)
    mask = a > p["alpha_thr"]
    col = unsharp(col, mask, p["sharp"])
    idx_s = quantize(col, mask, palette, k, p["lw"], p["salient"])
    idx_s, mask = clean(idx_s, mask, palette, p["de_keep"])
    ref_s = np.clip(col, 0, 255).astype(np.uint8)

    idx = np.zeros((th, tw), np.int32)
    alpha = np.zeros((th, tw), bool)
    ox = (tw - nw) // 2
    oy = max(ring, (foot - ring - nh + 1) if foot is not None else (th - nh) // 2)
    idx[oy:oy + nh, ox:ox + nw] = idx_s
    alpha[oy:oy + nh, ox:ox + nw] = mask
    ref = np.zeros((th, tw, 3), np.uint8)
    ref[oy:oy + nh, ox:ox + nw] = ref_s
    if outline:
        idx, alpha = px.add_selective_outline(idx, alpha, px.outline_table(palette), palette)
        if k:   # 아웃라인 색까지 포함해 색 수 상한을 지킨다(아웃라인 색 보호)
            ring_cols = np.unique(idx[alpha & ~px.erode(alpha)])
            idx = px.limit_colors(idx, alpha, palette, k, protect=ring_cols)
    info.update(outline="added" if outline else "none", fit="contain", scale=round(float(s), 4),
                foot=foot, foot_actual=int(np.where(alpha)[0].max()), _ref=ref)
    return idx, alpha, info


def process_detail(img, profile, palette=None, params=None):
    """PIL 이미지 → 팔레트 색 + 알파 0/255 의 RGBA 이미지."""
    pal = _load_pal(palette)
    idx, alpha, _ = run_detail(img, profile, pal, params)
    out = np.zeros(idx.shape + (4,), np.uint8)
    out[alpha, :3] = pal[idx[alpha]]
    out[alpha, 3] = 255
    return Image.fromarray(out, "RGBA")


def pixelize_detail(img, profile, palette=None, params=None):
    """pixelize_image 와 같은 반환형 (P 이미지, info) — collect·batch 에서 그대로 교체 가능."""
    pal = _load_pal(palette)
    prof = _profile(profile)
    idx, alpha, info = run_detail(img, prof, pal, params)
    out = px.to_palette_image(idx, alpha, pal)
    ramps = px.load_ramps() if len(pal) == 32 else dict(neon=[])
    nr = px.neon_ratio(idx, alpha, ramps["neon"])
    info.update(profile=profile if isinstance(profile, str) else None, colors=int(len(np.unique(idx[alpha]))),
                max_colors=int(prof.get("max_colors", 0)), neon_ratio=round(nr, 4),
                isolated_after=px.count_isolated(idx, alpha, pal),
                warnings=["neon %.0f%% > 10%%" % (100 * nr)] if nr > 0.10 else [])
    return out, info
