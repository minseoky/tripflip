#!/usr/bin/env python3
"""flat 모드: '군집 먼저, 축소 나중'. 원본에서 색 영역을 먼저 단순화하고, 그 라벨 맵을 다수결로 줄인다(색을 섞지 않는다).

detail 모드는 면적평균으로 먼저 줄인 뒤 팔레트에 매핑해, 경계의 안티앨리어싱 색이 엉뚱한 팔레트 색(노랑·분홍)으로 떨어져 얼룩이 생겼다.
1. 키잉(detail.key_background 재사용) → 피사체 bbox 를 작업 해상도(목표의 ≤8배)로 마스크 가중 축소.
2. 평탄화: 배경·가장자리 번짐 색을 안쪽 색으로 채움(헤일로 방지) → 메디안 → 에지 보존 양방향 평균(Lab).
3. K-means++(Lab, 고정 시드, 작은 고대비 점은 가중) → 가까운 군집 병합·전이(두 색 사이) 군집 제거 → trip32 로 매핑·병합.
4. 라벨 맵 다수결 다운샘플. 눈·입(셀 안 가장 어두운/밝은 군집이 면적 ≥20%, 얼굴 영역 우선)·얇은 선은 minority bias 로 보존.
5. 고립 점 정리 → 램프 최암색 선택적 아웃라인.
사용: python3 tools/pixelize/pixelize.py in.png out.png --profile enemy        (기본 --mode flat)
API : process_flat / pixelize_flat / run_flat / portrait_from_master
"""
import os
import sys

import numpy as np
from PIL import Image, ImageEnhance

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pixelize as px  # noqa: E402
import detail as dt  # noqa: E402

# k: 군집 수(프로필 flat.k), median: 메디안 창, sigma/iters: 양방향 평균(Lab), merge_c: 군집 중심 병합 ΔE, merge_p: 팔레트색 병합 ΔE,
# trans: 전이 군집(두 군집 사이 선분과의 거리) ΔE, face: 얼굴 영역(피사체 상단 비율), dark/light: 셀 면적 임계(얼굴/몸),
# dl: minority 로 인정하는 최소 명도차, thin_*: 필터에 지워진 얇은 선의 셀 면적 임계, work: 작업 해상도 배율(목표 대비)
DEFAULTS = dict(k=None, median=5, sigma=10.0, iters=2, merge_c=12.0, merge_p=8.0, trans=7.0,
                face=0.4, dark_face=0.20, dark_body=0.30, light_face=0.20, light_body=0.40,
                dark_full=0.40, light_full=0.50, dl=25.0, thin_dark=0.10, thin_light=0.12, work=8, sat=1.1, con=1.05,
                tol=38.0, edge_mult=1.7, speck=0.002, core=2, pad=0, lw=1.0, de_keep=35.0,
                checker=False, seed=0, max_samples=60000, clean=2, ref_palette=None, ref_de=60.0)


def _params(prof, params):
    p = dict(DEFAULTS)
    p.update(prof.get("flat", {}))
    p.update(params or {})
    return p


# ---------------------------------------------------------------- 평탄화
def fill_unknown(col, known, steps):
    """known 이 아닌 픽셀을 이웃(8방향)의 known 색 평균으로 steps 번 바깥으로 채운다."""
    col = col.copy()
    known = known.copy()
    h, w, _ = col.shape
    for _ in range(steps):
        if known.all():
            break
        k = known.astype(np.float32)
        num = np.zeros_like(col)
        cnt = np.zeros((h, w), np.float32)
        cp = np.pad(col * k[..., None], ((1, 1), (1, 1), (0, 0)))
        kp = np.pad(k, 1)
        for dy in range(3):
            for dx in range(3):
                if dy == 1 and dx == 1:
                    continue
                num += cp[dy:dy + h, dx:dx + w]
                cnt += kp[dy:dy + h, dx:dx + w]
        new = ~known & (cnt > 0)
        col[new] = num[new] / cnt[new][:, None]
        known |= new
    return col, known


def median_filter(rgb, size):
    """채널별 size×size 메디안(uint8)."""
    if size <= 1:
        return rgb
    r = size // 2
    pad = np.pad(rgb, ((r, r), (r, r), (0, 0)), mode="edge")
    h, w, _ = rgb.shape
    out = np.empty_like(rgb)
    for c in range(3):
        st = np.stack([pad[dy:dy + h, dx:dx + w, c] for dy in range(size) for dx in range(size)])
        out[..., c] = np.median(st, axis=0).astype(np.uint8)
    return out


def bilateral(lab, mask, sigma, iters, r=2):
    """Lab 에서 색 거리 가중 평균(공간 가중 없음, 반경 r). 계단 경계는 유지하고 질감·그라데이션은 평평하게. mask 밖 픽셀은 참여하지 않는다."""
    if iters <= 0 or sigma <= 0:
        return lab
    h, w, _ = lab.shape
    m = mask.astype(np.float32)
    for _ in range(iters):
        pad = np.pad(lab, ((r, r), (r, r), (0, 0)), mode="edge")
        mp = np.pad(m, r)
        num = lab.copy()
        den = np.ones((h, w), np.float32)
        for dy in range(2 * r + 1):
            for dx in range(2 * r + 1):
                if dy == r and dx == r:
                    continue
                nb = pad[dy:dy + h, dx:dx + w]
                wgt = np.exp(-((nb - lab) ** 2).sum(-1) / (2 * sigma * sigma)) * mp[dy:dy + h, dx:dx + w]
                num += wgt[..., None] * nb
                den += wgt
        lab = num / den[..., None]
    return lab


def box_mean(a, r):
    """(h,w,c) 정사각 (2r+1) 평균(가장자리 복제)."""
    h, w, _ = a.shape
    pad = np.pad(a, ((r + 1, r), (r + 1, r), (0, 0)), mode="edge").astype(np.float64)
    ii = pad.cumsum(0).cumsum(1)
    n = 2 * r + 1
    s = ii[n:n + h, n:n + w] - ii[:h, n:n + w] - ii[n:n + h, :w] + ii[:h, :w]
    return (s / (n * n)).astype(np.float32)


# ---------------------------------------------------------------- 군집화
def _merge_close(cent, cnt, thr):
    """가장 가까운 두 중심이 thr 미만이면 가중평균으로 합치기를 반복. 반환 (중심, 개수, 소속 맵 old→new)."""
    cent = [c.copy() for c in cent]
    cnt = [float(n) for n in cnt]
    owner = list(range(len(cent)))
    while len(cent) > 1:
        c = np.array(cent)
        d = np.sqrt(((c[:, None] - c[None]) ** 2).sum(-1))
        np.fill_diagonal(d, np.inf)
        i, j = np.unravel_index(d.argmin(), d.shape)
        if d[i, j] >= thr:
            break
        i, j = min(i, j), max(i, j)
        tot = cnt[i] + cnt[j]
        cent[i] = (cent[i] * cnt[i] + cent[j] * cnt[j]) / max(tot, 1e-9)
        cnt[i] = tot
        del cent[j], cnt[j]
        owner = [i if o == j else (o - 1 if o > j else o) for o in owner]
    return np.array(cent), np.array(cnt), np.array(owner)


def lab_to_rgb(lab):
    """CIELAB(D65) → sRGB 0~255 float (px.rgb_to_lab 의 역변환)."""
    lab = np.asarray(lab, np.float64)
    fy = (lab[..., 0] + 16) / 116
    fx, fz = fy + lab[..., 1] / 500, fy - lab[..., 2] / 200
    f = np.stack([fx, fy, fz], -1)
    xyz = np.where(f ** 3 > 216 / 24389, f ** 3, (116 * f - 16) / (24389 / 27)) * np.array([0.95047, 1.0, 1.08883])
    m = np.array([[0.4124564, 0.3575761, 0.1804375], [0.2126729, 0.7151522, 0.0721750], [0.0193339, 0.1191920, 0.9503041]])
    c = np.clip(xyz @ np.linalg.inv(m).T, 0, 1)
    c = np.where(c > 0.0031308, 1.055 * c ** (1 / 2.4) - 0.055, 12.92 * c)
    return c * 255


def _seg_dist(p, a, b):
    ab = b - a
    t = np.clip(((p - a) @ ab) / max(float(ab @ ab), 1e-9), 0, 1)
    return float(np.linalg.norm(p - (a + t * ab))), float(t)


def _drop_transition(cent, cnt, lab_img, assign, mask, thr, extra=()):
    """안티앨리어싱이 남긴 '두 색 사이' 얇은 군집(선분 거리<thr, 띠 모양, 면적 작음)을 가장 가까운 다른 군집으로 보낸다."""
    n = len(cent)
    if n < 3:
        return assign
    tot = max(float(cnt.sum()), 1.0)
    blob = {}
    for i in range(n):   # 덩어리 여부는 재배정 전 원래 군집으로 판정(띠 모양 군집끼리 합쳐져 두꺼워지는 것 방지)
        reg = (assign == i) & mask
        blob[i] = px.erode(px.erode(reg)).sum() >= 0.15 * max(reg.sum(), 1)
    for i in np.argsort(cnt):
        if cnt[i] > 0.05 * tot or (assign == i).sum() == 0:
            continue
        live = [j for j in range(n) if j != i and (assign == j).any()]
        near = False
        # 안티앨리어싱은 sRGB 에서 섞이므로 선분 검사도 sRGB 에서(거리 thr·2.5). extra: 키잉으로 지운 배경색 등
        ends = [lab_to_rgb(cent[j]) for j in live] + [lab_to_rgb(e) for e in extra]
        ci = lab_to_rgb(cent[i])
        for a in range(len(ends)):
            for b in range(a + 1, len(ends)):
                dd, t = _seg_dist(ci, ends[a], ends[b])
                if dd < thr * 2.5 and 0.1 < t < 0.9:
                    near = True
        if not near:
            continue
        if blob[i]:      # 덩어리(눈동자 등)는 유지
            continue
        d = ((cent[live] - cent[i]) ** 2).sum(1)
        j = live[int(d.argmin())]
        assign = np.where(assign == i, j, assign)
    return assign


def cluster_palette(pts, w, K, palette, p):
    """Lab 점 (N,3)·가중치 (N,) 를 군집화 → 군집별 trip32 인덱스. 반환 (pal_of_center (n,), centers Lab (n,3), counts)."""
    pl = px.rgb_to_lab(palette)
    pl[:, 0] *= p["lw"]
    pts = np.asarray(pts, np.float64)
    n = len(pts)
    if n > p["max_samples"]:
        sel = np.random.RandomState(p["seed"]).choice(n, p["max_samples"], replace=False)
        pts, w = pts[sel], w[sel]
    cent, lbl = px.kmeans_lab(pts, K, seed=p["seed"], weights=w)
    cnt = np.bincount(lbl, minlength=len(cent)).astype(np.float64)
    keep = cnt > 0
    cent, cnt = cent[keep], cnt[keep]
    cent, cnt, _ = _merge_close(cent, cnt, p["merge_c"])
    # 중심 → 팔레트 최근접(명도 가중 적용)
    cl = cent.copy()
    cl[:, 0] *= p["lw"]
    pal_of = ((cl[:, None] - pl[None]) ** 2).sum(-1).argmin(1)
    pal_of = _snap_to_ref(cent, pal_of, palette, p)
    # 서로 다른 군집이 서로 다른 '이웃한 비슷한 팔레트색' 으로 가는 것 방지: 팔레트 ΔE<merge_p 이면 큰 쪽으로 병합
    pall = px.rgb_to_lab(palette)
    order = np.argsort(-cnt)
    for ii, i in enumerate(order):
        for j in order[:ii]:
            if pal_of[i] != pal_of[j] and np.linalg.norm(pall[pal_of[i]] - pall[pal_of[j]]) < p["merge_p"]:
                pal_of[i] = pal_of[j]
                break
    return pal_of, cent, cnt


def ref_palette_from_image(img, palette=None, n=12):
    """기준 이미지(이미 trip32 색) → 면적순 상위 n 개 팔레트 인덱스 목록. 투명 픽셀은 무시, 팔레트에 없는 색은 최근접으로 본다."""
    pal = dt._load_pal(palette)
    a = np.asarray(img.convert("RGBA"))
    px_rgb = a[a[..., 3] > 127][:, :3]
    if not len(px_rgb):
        return []
    d = ((px_rgb[:, None].astype(np.int32) - pal[None].astype(np.int32)) ** 2).sum(-1) if len(px_rgb) < 4096 else None
    if d is None:
        uniq, inv, c = np.unique(px_rgb, axis=0, return_inverse=True, return_counts=True)
        near = ((uniq[:, None].astype(np.int32) - pal[None].astype(np.int32)) ** 2).sum(-1).argmin(1)
        cnt = np.bincount(near, weights=c, minlength=len(pal))
    else:
        cnt = np.bincount(d.argmin(1), minlength=len(pal)).astype(float)
    order = [int(i) for i in np.argsort(-cnt, kind="stable") if cnt[i] > 0]
    return order[:n]


def _snap_to_ref(cent, pal_of, palette, p):
    """ref_palette 가 있으면 군집 중심마다 그 색 집합에서 먼저 최근접(Lab ΔE ≤ ref_de)을 채택, 초과하면 전체 팔레트 결과 유지."""
    ref = p.get("ref_palette")
    if not ref:
        return pal_of
    ref = np.asarray(sorted(set(int(i) for i in ref)), int)
    pall = px.rgb_to_lab(palette)[ref]
    d = np.linalg.norm(cent[:, None] - pall[None], axis=-1)
    j = d.argmin(1)
    out = pal_of.copy()
    ok = d[np.arange(len(cent)), j] <= p["ref_de"]
    out[ok] = ref[j[ok]]
    return out


def _assign(lab, cent, p):
    cl = cent.copy()
    cl[:, 0] *= p["lw"]
    flat = lab.copy()
    flat[..., 0] *= p["lw"]
    return ((flat[:, :, None, :] - cl[None, None]) ** 2).sum(-1).argmin(-1)


def prune_centers(lab, mask, cent, pal_of, p, bg_lab=None):
    """전이(안티앨리어싱) 군집을 찾아 중심 목록에서 제거. 평탄화·원본 라벨 맵이 같은 군집 집합을 쓰게 한다."""
    assign = _assign(lab, cent, p)
    cnt = np.bincount(assign[mask], minlength=len(cent)).astype(np.float64)
    assign = _drop_transition(cent, cnt, lab, assign, mask, p["trans"], () if bg_lab is None else (bg_lab,))
    alive = np.bincount(assign[mask], minlength=len(cent)) > 0
    return cent[alive], pal_of[alive]


def label_map(lab, mask, pal_of, cent, p):
    """픽셀 → 최근접 군집 → 팔레트 인덱스 맵(-1 = 마스크 밖)."""
    return np.where(mask, pal_of[_assign(lab, cent, p)], -1).astype(np.int32)


# ---------------------------------------------------------------- 다운샘플
def _area_weights(n_src, n_dst):
    """(n_dst, n_src) 행렬: 목표 셀 i 가 덮는 원본 구간 [i·r,(i+1)·r) 와 각 원본 픽셀의 겹친 길이 / r (정확한 면적 평균)."""
    r = n_src / n_dst
    lo = np.arange(n_dst)[:, None] * r
    hi = lo + r
    j = np.arange(n_src)[None, :]
    return np.clip(np.minimum(hi, j + 1) - np.maximum(lo, j), 0, None) / r


def area_resize(a, size):
    """(H,W) 또는 (H,W,C) → (nh,nw[,C]) 정확한 면적 평균. PIL BOX 는 1px 선을 놓치는 경우가 있어 직접 계산한다."""
    a = np.asarray(a, np.float32)
    nw, nh = size
    wy = _area_weights(a.shape[0], nh).astype(np.float32)
    wx = _area_weights(a.shape[1], nw).astype(np.float32)
    if a.ndim == 2:
        return wy @ a @ wx.T
    return np.stack([wy @ a[..., c] @ wx.T for c in range(a.shape[2])], -1)


def _box_frac(m, size):
    return area_resize(m.astype(np.float32), size)


def downsample_labels(flat_lab, raw_lab, fg, size, palette, p, face_rows=0.0, full=False, core=None):
    """라벨 맵 두 장(평탄화·원본)을 size=(nw,nh) 로 다수결 축소. 셀마다 최빈 라벨, 단 눈·입·얇은 선(minority)은 우선.
    반환 (idx (nh,nw), opaque (nh,nw), bias (nh,nw) bool)."""
    nw, nh = size
    L = px.rgb_to_lab(palette)[:, 0]
    labels = [int(v) for v in np.unique(np.concatenate([flat_lab[flat_lab >= 0], raw_lab[raw_lab >= 0]]))]
    fgf = _box_frac(fg, size)
    area = np.maximum(fgf, 1e-6)
    F = np.stack([_box_frac(flat_lab == l, size) / area for l in labels])
    R = np.stack([_box_frac(raw_lab == l, size) / area for l in labels])
    Ls = np.array([L[l] for l in labels])[:, None, None]
    major = F.argmax(0)
    Lmaj = np.take_along_axis(np.broadcast_to(Ls, F.shape), major[None], 0)[0]
    rows = np.arange(nh)[:, None] < face_rows * nh
    face = np.broadcast_to(rows, (nh, nw))
    if full:
        dk_thr = np.full((nh, nw), p["dark_full"])
        lt_thr = np.full((nh, nw), p["light_full"])
    else:
        dk_thr = np.where(face, p["dark_face"], p["dark_body"])
        lt_thr = np.where(face, p["light_face"], p["light_body"])
    dl = p["dl"]
    td, tl = (9.0, 9.0) if full else (p["thin_dark"], p["thin_light"])   # 전면 이미지(카드·배경)는 얇은 선 보존을 끈다(점 노이즈 방지)
    dark_ok = ((R >= dk_thr) | ((R >= td) & (F <= 0.5 * R))) & (Lmaj - Ls > dl)
    light_ok = ((R >= lt_thr) | ((R >= tl) & (F <= 0.5 * R))) & (Ls - Lmaj > dl)
    dpick = np.where(dark_ok, Ls, np.inf).argmin(0)
    lpick = np.where(light_ok, Ls, -np.inf).argmax(0)
    has_d, has_l = dark_ok.any(0), light_ok.any(0)
    pick = np.where(has_d, dpick, np.where(has_l, lpick, major))
    bias = (has_d | has_l) & (pick != major)
    lab_arr = np.array(labels, np.int32)
    idx = lab_arr[pick]
    opaque = (fgf >= 0.5) | (bias & (fgf >= 0.1))
    if core is not None and not full:
        # 얇은 선(안쪽 core 가 없는 셀, 전경 20~50%)은 주변 불투명 셀과 명도 대비가 클 때만 살린다 — 안테나·머리카락 한 올.
        # 실루엣 가장자리의 같은 색 띠는 대비가 없어 제외되므로 몸이 부풀지 않는다.
        thin = (fgf >= 0.2) & ~opaque & (_box_frac(core, size) < 0.05)
        if thin.any():
            Lp = np.take_along_axis(np.broadcast_to(Ls, F.shape), pick[None], 0)[0]
            sol = opaque.astype(np.float32)
            num = sum(np.roll(Lp * sol, (dy, dx), (0, 1)) for dy in range(-2, 3) for dx in range(-2, 3) if dy or dx)
            den = sum(np.roll(sol, (dy, dx), (0, 1)) for dy in range(-2, 3) for dx in range(-2, 3) if dy or dx)
            contrast = np.where(den > 0, np.abs(Lp - num / np.maximum(den, 1)) > dl, True)
            keep = thin & contrast
            opaque = opaque | keep
            bias = bias | keep
    return idx, opaque, bias, F, labels


def _drop_edge_bias(idx, opaque, bias, F, labels):
    """실루엣 가장자리 셀의 minority(밝은 점)는 배경과 섞인 안티앨리어싱 잔재라 버리고 최빈 라벨을 쓴다(윤곽선 위 흰 점 방지)."""
    edge = opaque & ~px.erode(opaque, True)
    major = np.array(labels, np.int32)[F.argmax(0)]
    return np.where(edge & bias, major, idx), bias & ~edge


def clean_labels(idx, alpha, bias, palette, de_keep, max_area=2):
    """면적 ≤ max_area 인 작은 조각을 이웃 최빈색에 흡수(minority bias 로 뽑힌 눈·얇은 선은 예외) → 고립 1px·구멍 정리(detail.clean 재사용)."""
    idx = idx.copy()
    keys = np.where(alpha, idx, -1)
    lab, areas = px._label(keys, False)
    for L in np.where(areas <= max_area)[0]:
        reg = lab == L
        y, x = np.argwhere(reg)[0]
        if keys[y, x] < 0 or bias[reg].any():
            continue
        c = px._neighbor_mode(idx, alpha, reg)
        if c >= 0:
            idx[reg] = c
    return dt.clean(idx, alpha, palette, de_keep)


# ---------------------------------------------------------------- 메인
def _checker(idx, F, labels, palette, p):
    """큰 면의 완만한 그라데이션: 셀의 두 최다 라벨이 35~65% 씩이고 서로 가까운 색이면 체커 디더 2단."""
    nh, nw = idx.shape
    order = np.argsort(-F, axis=0)
    a, b = order[0], order[1]
    fa = np.take_along_axis(F, a[None], 0)[0]
    fb = np.take_along_axis(F, b[None], 0)[0]
    lab_arr = np.array(labels)
    pa, pb = lab_arr[a], lab_arr[b]
    pl = px.rgb_to_lab(palette)
    de = np.linalg.norm(pl[pa] - pl[pb], axis=-1)
    use = (pa != pb) & (fa >= 0.34) & (fb >= 0.34) & (fa + fb >= 0.85) & (de <= 34)
    yy, xx = np.mgrid[0:nh, 0:nw]
    chk = (yy + xx) % 2 == 0
    out = idx.copy()
    out[use] = np.where(chk, pa, pb)[use]
    return out


def _prepare_rgb(rgb, p):
    if p["sat"] != 1.0:
        rgb = ImageEnhance.Color(rgb).enhance(p["sat"])
    if p["con"] != 1.0:
        rgb = ImageEnhance.Contrast(rgb).enhance(p["con"])
    return rgb


def _shrink(rgb_img, fg, size, core):
    """피사체를 작업 해상도로 축소. 색은 전경을 core px 침식한 안쪽에서만 평균(경계 번짐·배경색 혼합 제외),
    안쪽 색이 부족한 경계 셀은 이웃 안쪽 색으로 1칸 채운다(얇은 선처럼 안쪽이 아예 없는 셀은 자기 색 유지). 반환 (색 (h,w,3), 마스크)"""
    ew = fg.copy()
    for _ in range(core):
        ew = px.erode(ew, True)
    arr = np.asarray(rgb_img).astype(np.float32)
    f, c = fg.astype(np.float32), ew.astype(np.float32)
    chans = [arr[..., i] * c for i in range(3)] + [c] + [arr[..., i] * f for i in range(3)] + [f]
    r = area_resize(np.stack(chans, -1), size)
    cw, fw = r[..., 3], r[..., 7]
    mask = fw > 0.5
    if not mask.any():
        mask = fw > 0
    inner = mask & (cw >= 0.4 * fw)
    core_col = r[..., 0:3] / np.maximum(cw, 1e-4)[..., None]
    own_col = r[..., 4:7] / np.maximum(fw, 1e-4)[..., None]
    filled, got = fill_unknown(np.where(inner[..., None], core_col, 0), inner, 1)
    col = np.where(got[..., None], filled, own_col)
    return col, mask


def _flatten_to_labels(col, mask, palette, K, p, fill_steps=8, bg_lab=None):
    """작업 해상도 색 (h,w,3 float) → (평탄화 라벨, 원본 라벨, 평탄화 RGB)."""
    col, known = fill_unknown(col, mask, fill_steps)
    rgb8 = np.clip(col, 0, 255).astype(np.uint8)
    med = median_filter(rgb8, int(p["median"]))
    lab_raw = px.rgb_to_lab(rgb8).astype(np.float32)
    lab_med = px.rgb_to_lab(med).astype(np.float32)
    lab_f = bilateral(lab_med, known, p["sigma"], int(p["iters"]))
    # 작은 고대비 점(눈·하이라이트·선)에 군집 가중
    contrast = np.linalg.norm(lab_raw - box_mean(lab_raw, 4), axis=-1)
    wt = 1.0 + 3.0 * (contrast > 25)
    # 메디안이 지운 얇은 선·작은 점의 원본 색도 군집 후보에 넣는다(안티앨리어싱 띠는 군집이 돼도 뒤에서 전이 군집으로 제거)
    lost = mask & (np.linalg.norm(lab_raw - lab_f, axis=-1) > 25)
    pts = np.concatenate([lab_f[mask], lab_raw[lost]])
    w = np.concatenate([wt[mask], np.full(int(lost.sum()), 4.0)])
    pal_of, cent, cnt = cluster_palette(pts, w, K, palette, p)
    cent, pal_of = prune_centers(lab_f, mask, cent, pal_of, p, bg_lab)
    flat_lab = label_map(lab_f, mask, pal_of, cent, p)
    raw_lab = label_map(lab_raw, mask, pal_of, cent, p)
    return flat_lab, raw_lab, lab_f


def run_flat_frame(img, prof, palette, p):
    """전체 프레임 초상화(프로필 "frame": true) — 키잉 없이 정사각 전체를 변환하되 배경을 **단색 면 하나**로 고정한다.
    1) 모서리 배경색 flood-fill 로 배경 영역을 구하고(피사체 내부의 같은 색은 보존) 2) 피사체만 군집·다수결 축소
    3) 배경은 팔레트 최근접 한 색으로 채운다(조각난 얼룩 없음) 4) 피사체 바깥에만 윤곽(프레임 가장자리·하단 크롭에는 없음).
    반환 (idx, alpha 전부 True, info)."""
    tw, th = prof["size"]
    K = int(p["k"] or prof.get("kmeans") or 10)
    cap = int(p["work"])
    rgb_img = _prepare_rgb(dt._cover_crop(img.convert("RGB"), tw, th), p)
    W, H = rgb_img.size
    s = min(1.0, cap * tw / W)
    ww, wh = max(tw, int(round(W * s))), max(th, int(round(H * s)))
    rgb_img = rgb_img.resize((ww, wh), Image.BOX)
    fg = dt.key_background(rgb_img, dict(tol=p["tol"], edge_mult=p["edge_mult"], speck=p["speck"]))
    if not fg.any():
        raise ValueError("피사체를 찾지 못했다(배경 제거 후 비어 있음)")
    bg_rgb = dt.bg_color(np.asarray(rgb_img).astype(np.float32))
    bg_lab = px.rgb_to_lab(bg_rgb)
    pal_lab = px.rgb_to_lab(palette)
    bg_idx = int(((pal_lab - bg_lab) ** 2).sum(-1).argmin())
    col, mask = _shrink(rgb_img, fg, (ww, wh), int(p["core"]))
    flat_lab, raw_lab, _ = _flatten_to_labels(col, mask, palette, K, p, bg_lab=bg_lab)
    face_rows = float(prof.get("face_rows", p["face"]))
    idx_s, op_s, bias, F, labels = downsample_labels(flat_lab, raw_lab, mask, (tw, th), palette, p, face_rows,
                                                      core=px.erode(px.erode(mask, True), True))
    idx_s, bias = _drop_edge_bias(idx_s, op_s, bias, F, labels)
    idx_s, op_s = clean_labels(idx_s, op_s, bias, palette, p["de_keep"], max_area=int(p["clean"]))
    # 배경색과 거의 같은 피사체 셀(흰 옷 등)은 배경 라벨로 합쳐 같은 색의 다른 라벨이 생기지 않게 한다
    near = np.linalg.norm(pal_lab[idx_s] - pal_lab[bg_idx], axis=-1) < p["merge_p"]
    idx_s = np.where(op_s & near & ~bias, bg_idx, idx_s)
    idx = np.where(op_s, idx_s, bg_idx).astype(np.int32)
    alpha = op_s.copy()
    if prof.get("outline", True):
        idx, alpha = px.add_selective_outline(idx, alpha, px.outline_table(palette), palette)
        ring_cols = np.unique(idx[alpha & ~px.erode(alpha)])
        idx = px.limit_colors(idx, alpha, palette, int(prof.get("max_colors", 0)) or K, protect=ring_cols)
    idx = np.where(alpha, idx, bg_idx).astype(np.int32)
    ref = np.clip(area_resize(np.asarray(rgb_img).astype(np.float32), (tw, th)), 0, 255).astype(np.uint8)
    info = dict(mode="flat", size=[tw, th], k=K, sat=p["sat"], con=p["con"], median=p["median"], sigma=p["sigma"],
                outline="added", fit="frame", bg_idx=bg_idx, bias_cells=int(bias.sum()), _ref=ref)
    return idx, np.ones((th, tw), bool), info


def run_flat(img, profile, palette=None, params=None):
    """→ (idx, alpha, info). idx 는 팔레트 인덱스(h,w), alpha 는 bool."""
    prof = dt._profile(profile)
    if prof.get("frame"):
        return run_flat_frame(img, prof, dt._load_pal(palette), _params(prof, params))
    p = _params(prof, params)
    palette = dt._load_pal(palette)
    tw, th = prof["size"]
    K = int(p["k"] or prof.get("kmeans") or 10)
    full = prof.get("kind") in dt.FULL_KINDS or prof.get("bg") == "none"
    info = dict(mode="flat", size=[tw, th], k=K, sat=p["sat"], con=p["con"], median=p["median"], sigma=p["sigma"])
    cap = int(p["work"])
    rgb_img = img.convert("RGB")

    if full:
        rgb_img = _prepare_rgb(dt._cover_crop(rgb_img, tw, th), p)
        W, H = rgb_img.size
        s = min(1.0, cap * tw / W)
        ww, wh = max(tw, int(round(W * s))), max(th, int(round(H * s)))
        col = area_resize(np.asarray(rgb_img), (ww, wh))
        work = col
        mask = np.ones((wh, ww), bool)
        flat_lab, raw_lab, _ = _flatten_to_labels(col, mask, palette, K, p, fill_steps=0)
        idx, opaque, bias, F, labels = downsample_labels(flat_lab, raw_lab, mask, (tw, th), palette, p, 0.0, full=True)
        if p["checker"]:
            idx = _checker(idx, F, labels, palette, p)
        alpha = np.ones((th, tw), bool)
        info.update(outline="none", fit="cover", _ref=np.clip(area_resize(work, (tw, th)), 0, 255).astype(np.uint8))
        return idx, alpha, info

    fg = dt.key_background(img, dict(tol=p["tol"], edge_mult=p["edge_mult"], speck=p["speck"]))
    if not fg.any():
        raise ValueError("피사체를 찾지 못했다(배경 제거 후 비어 있음)")
    ys, xs = np.where(fg)
    pad = int(p["pad"])
    x0, x1 = max(0, xs.min() - pad), min(fg.shape[1], xs.max() + 1 + pad)
    y0, y1 = max(0, ys.min() - pad), min(fg.shape[0], ys.max() + 1 + pad)
    rgb_full = _prepare_rgb(rgb_img, p)
    bg_lab = px.rgb_to_lab(dt.bg_color(np.asarray(rgb_full).astype(np.float32)))
    rgb_img = rgb_full.crop((x0, y0, x1, y1))
    fg = fg[y0:y1, x0:x1]
    w, h = rgb_img.size
    outline = bool(prof.get("outline", True))
    ring = 1 if outline else 0
    foot = prof.get("foot")
    max_w = tw - 2 * ring
    max_h = (foot - 2 * ring + 1) if foot is not None else th - 2 * ring
    s = min(max_w / w, max_h / h)
    nw, nh = max(1, min(max_w, round(w * s))), max(1, min(max_h, round(h * s)))
    # 작업 해상도: 목표 대비 cap 배(원본이 더 작으면 그대로)
    ws = min(1.0, cap * max(nw, nh) / max(w, h))
    ww, wh = max(nw, int(round(w * ws))), max(nh, int(round(h * ws)))
    col, mask = _shrink(rgb_img, fg, (ww, wh), int(p["core"]))
    flat_lab, raw_lab, _ = _flatten_to_labels(col, mask, palette, K, p, bg_lab=bg_lab)
    face_rows = float(prof.get("face_rows", p["face"]))
    idx_s, op_s, bias, F, labels = downsample_labels(flat_lab, raw_lab, mask, (nw, nh), palette, p, face_rows,
                                                      core=px.erode(px.erode(mask, True), True))
    idx_s, bias = _drop_edge_bias(idx_s, op_s, bias, F, labels)
    idx_s, op_s = clean_labels(idx_s, op_s, bias, palette, p["de_keep"], max_area=int(p["clean"]))
    ref_s = np.clip(area_resize(col, (nw, nh)), 0, 255).astype(np.uint8)

    idx = np.zeros((th, tw), np.int32)
    alpha = np.zeros((th, tw), bool)
    ox = (tw - nw) // 2
    oy = max(ring, (foot - ring - nh + 1) if foot is not None else (th - nh) // 2)
    idx[oy:oy + nh, ox:ox + nw] = idx_s
    alpha[oy:oy + nh, ox:ox + nw] = op_s
    ref = np.zeros((th, tw, 3), np.uint8)
    ref[oy:oy + nh, ox:ox + nw] = ref_s
    if outline:
        idx, alpha = px.add_selective_outline(idx, alpha, px.outline_table(palette), palette)
        if prof.get("cut_bottom") and oy + nh < th:   # 크롭으로 잘린 아래쪽에는 윤곽선을 두지 않는다(초상화 어깨)
            alpha[oy + nh, ox:ox + nw] &= ~op_s[nh - 1]
        if K:
            ring_cols = np.unique(idx[alpha & ~px.erode(alpha)])
            idx = px.limit_colors(idx, alpha, palette, int(prof.get("max_colors", 0)) or K, protect=ring_cols)
    info.update(outline="added" if outline else "none", fit="contain", scale=round(float(s), 4),
                foot=foot, foot_actual=int(np.where(alpha)[0].max()), bias_cells=int(bias.sum()), _ref=ref)
    return idx, alpha, info


def process_flat(img, profile, palette=None, params=None):
    """PIL 이미지 → 팔레트 색 + 알파 0/255 의 RGBA 이미지."""
    pal = dt._load_pal(palette)
    idx, alpha, _ = run_flat(img, profile, pal, params)
    out = np.zeros(idx.shape + (4,), np.uint8)
    out[alpha, :3] = pal[idx[alpha]]
    out[alpha, 3] = 255
    return Image.fromarray(out, "RGBA")


def pixelize_flat(img, profile, palette=None, params=None):
    """pixelize_image 와 같은 반환형 (P 이미지, info) — collect·batch 에서 그대로 교체 가능."""
    pal = dt._load_pal(palette)
    prof = dt._profile(profile)
    idx, alpha, info = run_flat(img, prof, pal, params)
    out = px.to_palette_image(idx, alpha, pal)
    ramps = px.load_ramps() if len(pal) == 32 else dict(neon=[])
    nr = px.neon_ratio(idx, alpha, ramps["neon"])
    info.update(profile=profile if isinstance(profile, str) else None, colors=int(len(np.unique(idx[alpha]))),
                max_colors=int(prof.get("max_colors", 0)), neon_ratio=round(nr, 4),
                isolated_after=px.count_isolated(idx, alpha, pal),
                warnings=["neon %.0f%% > 10%%" % (100 * nr)] if nr > 0.10 else [])
    return out, info


# ---------------------------------------------------------------- 초상화 파생
HEAD_FRAC = 0.55   # 지시서 '약 42%'는 보통 등신 기준. 이 프로젝트의 치비(2~3등신)는 얼굴이 ~55% 까지 내려와 42% 로는 모자·머리 윗부분만 잘린다.


def _main_component(fg):
    """가장 큰 4-연결 전경 성분만(옆에 떠 있는 동반 소품·먼지 제외). 256px 이하로 줄여 라벨링."""
    s = max(1, min(fg.shape) // 256)
    small = fg[::s, ::s]
    lab = dt._label_small(small)
    cnt = np.bincount(lab[small])
    cnt[0] = 0
    keep = lab == int(cnt.argmax())
    big = np.kron(keep, np.ones((s, s), bool))[:fg.shape[0], :fg.shape[1]]
    out = np.zeros_like(fg)
    out[:big.shape[0], :big.shape[1]] = big
    for _ in range(s + 1):
        out = px.dilate(out, True)
    return fg & out


def head_crop(img, params=None):
    """전신 마스터(RGBA 키잉본 또는 단색 배경 RGB) → 머리+어깨 정사각 크롭(RGBA). 주 피사체 bbox 상단 head_frac(기본 55%), 가로는 그 구간 피사체 중심."""
    p = dict(DEFAULTS, **(params or {}))
    fg = dt.key_background(img, dict(tol=p["tol"], edge_mult=p["edge_mult"], speck=p["speck"]))
    fg = _main_component(fg)
    ys, xs = np.where(fg)
    top, bot = ys.min(), ys.max() + 1
    bh = bot - top
    side = max(8, int(round(bh * float(p.get("head_frac", HEAD_FRAC)))))
    band = fg[top:top + side]
    bx = np.where(band.any(0))[0]
    side = min(int(0.75 * bh), max(side, int(0.95 * (bx.max() - bx.min() + 1))))   # 머리 폭이 더 넓으면 정사각을 넓힌다
    band = fg[top:top + side]
    bx = np.where(band.any(0))[0]
    cx = int(round(np.average(np.where(band)[1])))
    cx = int(round(0.5 * cx + 0.5 * ((bx.min() + bx.max()) / 2)))
    left = cx - side // 2
    rgba = np.asarray(img.convert("RGB")).copy()
    a = (fg * 255).astype(np.uint8)
    full = np.dstack([rgba, a])
    pad = side
    canvas = np.zeros((full.shape[0] + 2 * pad, full.shape[1] + 2 * pad, 4), np.uint8)
    canvas[pad:pad + full.shape[0], pad:pad + full.shape[1]] = full
    canvas[..., :3][canvas[..., 3] == 0] = np.asarray(img.convert("RGB"))[2, 2]
    t, l = top + pad, left + pad
    return Image.fromarray(canvas[t:t + side, l:l + side], "RGBA")


def portrait_from_master(img_rgba_keyed, size=96, palette=None, params=None):
    """전신 마스터 → 같은 캐릭터의 머리+어깨 초상화(size×size, flat 모드, 눈 보존 규칙 적용). 반환 RGBA."""
    crop = head_crop(img_rgba_keyed, params)
    prof = dict(px.PROFILES["portrait"])
    prof["size"] = [size, size]
    prof["foot"] = None
    prof["frame"] = False   # 마스터 파생은 키잉본(투명 배경) 경로
    prof["face_rows"] = 0.75
    prof["cut_bottom"] = True
    return process_flat(crop, prof, palette, params)
