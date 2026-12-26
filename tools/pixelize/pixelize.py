#!/usr/bin/env python3
"""AI 생성 이미지 → 픽셀아트 에셋 후처리 (Pillow + numpy 만 사용).

사용: python3 tools/pixelize/pixelize.py in.png out.png --profile enemy
알고리즘: 배경 키 제거 → 격자 추정 → 셀 최빈색 다운스케일 → 고정 팔레트(CIELAB) →
고립 픽셀/작은 블롭 제거 → 피사체 크롭·크기 맞춤 → 바깥 1px 아웃라인 → 팔레트 PNG.
팔레트 PNG 의 인덱스 0 은 투명 전용이며 팔레트 색은 인덱스 1..N 에 놓인다.
"""
import argparse
import json
import os
import sys
from collections import deque, namedtuple

import numpy as np
from PIL import Image, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
DEFAULT_PALETTE = os.path.join(ROOT, "palette", "trip32.hex")   # ART_BIBLE §2 정본
RAMPS_PATH = os.path.join(ROOT, "palette", "trip32_ramps.json")

# 프로필 파라미터는 profiles.json (README 튜닝 표 참고). size: 출력 캔버스, grid: 1024px 원본 기준 기본 격자 폭,
# bg: none|key|solid:#hex, outline: 바깥 1px 아웃라인, iso: 고립 제거 반복, blob: 최소 블롭 면적,
# margin: 캔버스 여백 비율, fit: contain|cover, kmeans: 스프라이트별 군집 수(0=끔), merge: 색 병합 ΔE,
# major: 3x3 다수결 반복, cell: mode(최빈색)|mean(셀 평균; 디더링 원본을 평탄화)
with open(os.path.join(HERE, "profiles.json"), encoding="utf-8") as _f:
    PROFILES = {k: dict(v, size=tuple(v["size"])) for k, v in json.load(_f).items()}

GRID_CONF_MIN = 0.12
L_WEIGHT = 1.5   # 팔레트 매칭 시 CIELAB 명도 가중(파스텔이 어두운 채도색으로 끌려가 음영이 사라지는 것 방지)

Grid = namedtuple("Grid", "g ox oy conf")


# ---------------------------------------------------------------- 팔레트/색공간
def load_palette(path=None):
    """.hex(RRGGBB [이름], ';' 주석) 또는 .json 팔레트 → (N,3) uint8."""
    path = path or DEFAULT_PALETTE
    if path.endswith(".json"):
        with open(path, encoding="utf-8") as f:
            hexes = json.load(f)["hex"]
    else:
        hexes = []
        with open(path, encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if line and not line.startswith(";"):
                    hexes.append(line.split()[0])
    cols = [[int(h.lstrip("#")[i:i + 2], 16) for i in (0, 2, 4)] for h in hexes]
    return np.array(cols, np.uint8)


def load_ramps(path=None):
    """palette/trip32_ramps.json: {ramps: {이름: [최암→최명 인덱스]}, primary: {인덱스: 램프}, neon: [...]}."""
    with open(path or RAMPS_PATH, encoding="utf-8") as f:
        return json.load(f)


def outline_table(palette, ramps=None):
    """팔레트 인덱스 → 그 색이 속한 대표 램프의 최암색 인덱스(선택적 아웃라인, ART_BIBLE §3-2).
    trip32 가 아닌 팔레트(길이≠32)는 램프 정보가 없으므로 팔레트 최암색 하나로 대체한다."""
    n = len(palette)
    if n != 32:
        return np.full(n, int(rgb_to_lab(palette)[:, 0].argmin()), np.int32)
    ramps = ramps or load_ramps()
    return np.array([ramps["ramps"][ramps["primary"][str(i)]][0] for i in range(n)], np.int32)


def rgb_to_lab(rgb):
    c = np.asarray(rgb, np.float64) / 255.0
    c = np.where(c > 0.04045, ((c + 0.055) / 1.055) ** 2.4, c / 12.92)
    m = np.array([[0.4124564, 0.3575761, 0.1804375],
                  [0.2126729, 0.7151522, 0.0721750],
                  [0.0193339, 0.1191920, 0.9503041]])
    xyz = c @ m.T / np.array([0.95047, 1.0, 1.08883])
    f = np.where(xyz > 216 / 24389, np.cbrt(xyz), (24389 / 27 * xyz + 16) / 116)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]),
                     200 * (f[..., 1] - f[..., 2])], axis=-1)


def merge_similar(cells, alpha, thr):
    """셀 색 중 ΔE<thr 인 것을 최빈 색으로 합친다(팔레트 경계에 걸린 평탄면이 얼룩지는 것 방지)."""
    if thr <= 0 or not alpha.any():
        return cells
    px_ = cells[alpha]
    uniq, inv, cnt = np.unique(px_, axis=0, return_inverse=True, return_counts=True)
    inv = inv.reshape(-1)
    lab = rgb_to_lab(uniq)
    centers, owner = [], np.zeros(len(uniq), int)
    for i in np.argsort(-cnt):
        if centers:
            d = np.sqrt(((lab[centers] - lab[i]) ** 2).sum(1))
            j = int(d.argmin())
            if d[j] < thr:
                owner[i] = centers[j]
                continue
        centers.append(i)
        owner[i] = i
    out = cells.copy()
    out[alpha] = uniq[owner][inv]
    return out


def nearest_palette(rgb, palette):
    """(...,3) uint8 → 팔레트 인덱스 (CIELAB 거리, 디더 없음)."""
    flat = rgb.reshape(-1, 3)
    uniq, inv = np.unique(flat, axis=0, return_inverse=True)
    diff = rgb_to_lab(uniq)[:, None, :] - rgb_to_lab(palette)[None, :, :]
    diff[..., 0] *= L_WEIGHT
    d = (diff ** 2).sum(-1)
    return d.argmin(1)[inv.reshape(-1)].reshape(rgb.shape[:-1]).astype(np.int32)


def kmeans_lab(lab, k, seed=0, weights=None, iters=25):
    """가중 k-means(고정 시드 k-means++). lab (N,3) → (centers (K,3), labels (N,))."""
    lab = np.asarray(lab, np.float64)
    n = len(lab)
    w = np.ones(n) if weights is None else np.asarray(weights, np.float64)
    k = max(1, min(k, n))
    rng = np.random.RandomState(seed)
    cent = [lab[rng.choice(n, p=w / w.sum())]]
    d2 = ((lab - cent[0]) ** 2).sum(1)
    for _ in range(1, k):
        pr = d2 * w
        if pr.sum() <= 0:
            break
        cent.append(lab[rng.choice(n, p=pr / pr.sum())])
        d2 = np.minimum(d2, ((lab - cent[-1]) ** 2).sum(1))
    cent = np.array(cent)
    for _ in range(iters):
        lbl = ((lab[:, None, :] - cent[None]) ** 2).sum(-1).argmin(1)
        new = cent.copy()
        for j in range(len(cent)):
            m = lbl == j
            if m.any():
                new[j] = (lab[m] * w[m, None]).sum(0) / w[m].sum()
        if np.allclose(new, cent, atol=1e-3):
            break
        cent = new
    lbl = ((lab[:, None, :] - cent[None]) ** 2).sum(-1).argmin(1)
    return cent, lbl


def _match_palette_lab(lab, palette):
    diff = lab[:, None, :] - rgb_to_lab(palette)[None, :, :]
    diff[..., 0] *= L_WEIGHT
    return (diff ** 2).sum(-1).argmin(1)


def smooth_cells(cells, alpha, thr, passes=1):
    """셀 단위 양방향 평활: 3x3 이웃 중 CIELAB 거리 < thr 인 불투명 셀만 평균(디더링·해칭을 평탄화,
    thr 보다 먼 색의 경계는 보존). thr<=0 이면 끔."""
    if thr <= 0 or passes <= 0 or not alpha.any():
        return cells
    cur = cells.astype(np.float64)
    for _ in range(passes):
        lab = rgb_to_lab(np.clip(cur, 0, 255))
        acc = cur.copy()
        cnt = np.ones(alpha.shape)
        for dy, dx in NB8:
            nb_a = _shift(alpha, dy, dx, False)
            nb_lab = np.stack([_shift(lab[..., c], dy, dx, 0.0) for c in range(3)], -1)
            nb_c = np.stack([_shift(cur[..., c], dy, dx, 0.0) for c in range(3)], -1)
            ok = nb_a & alpha & (np.sqrt(((nb_lab - lab) ** 2).sum(-1)) < thr)
            acc += nb_c * ok[..., None]
            cnt += ok
        cur = np.where(alpha[..., None], acc / cnt[..., None], cur)
    return np.clip(np.rint(cur), 0, 255).astype(np.uint8)


def adaptive_palette_map(cells, alpha, palette, k=12, seed=0):
    """스프라이트별 적응형 팔레트: 셀 색을 k-means(LAB)로 군집 → 중심색을 전역 팔레트 최근접색에 매핑
    (같은 색에 걸린 군집은 자동 병합). k<=0 이면 픽셀별 직접 양자화."""
    if k <= 0 or not alpha.any():
        return nearest_palette(cells, palette)
    uniq, inv, cnt = np.unique(cells[alpha], axis=0, return_inverse=True, return_counts=True)
    inv = inv.reshape(-1)
    lab = rgb_to_lab(uniq)
    cent, lbl = kmeans_lab(lab, k, seed=seed, weights=cnt)
    # 중심(평균)은 가장자리 번짐에 끌려 색상이 밀리므로, 군집별 가중 중앙값(LAB)으로 팔레트에 매핑한다
    med = cent.copy()
    for j in range(len(cent)):
        m = lbl == j
        if m.any():
            for c in range(3):
                o = np.argsort(lab[m, c])
                cw = np.cumsum(cnt[m][o])
                med[j, c] = lab[m, c][o][int(np.searchsorted(cw, cw[-1] / 2.0))]
    pal_of = _match_palette_lab(med, palette)
    idx = np.zeros(alpha.shape, np.int32)
    idx[alpha] = pal_of[lbl][inv]
    return idx


# ---------------------------------------------------------------- 형태 연산
def _shift(m, dy, dx, fill):
    out = np.full_like(m, fill)
    h, w = m.shape
    ys, yd = (slice(0, h - dy), slice(dy, h)) if dy >= 0 else (slice(-dy, h), slice(0, h + dy))
    xs, xd = (slice(0, w - dx), slice(dx, w)) if dx >= 0 else (slice(-dx, w), slice(0, w + dx))
    out[yd, xd] = m[ys, xs]
    return out


NB4 = [(-1, 0), (1, 0), (0, -1), (0, 1)]
NB8 = NB4 + [(-1, -1), (-1, 1), (1, -1), (1, 1)]


def dilate(m, n8=False):
    out = m.copy()
    for dy, dx in (NB8 if n8 else NB4):
        out |= _shift(m, dy, dx, False)
    return out


def erode(m, n8=False):
    out = m.copy()
    for dy, dx in (NB8 if n8 else NB4):
        out &= _shift(m, dy, dx, True)
    return out


# ---------------------------------------------------------------- 배경 제거
KEY_COLORS = {"white": (255, 255, 255), "green": (0, 255, 0), "magenta": (255, 0, 255)}
SATURATED_CHROMA = 50.0   # CIELAB 채도가 이보다 크면 녹/마젠타 크로마키로 보고 가장자리 번짐(spill)을 지운다


def parse_key(spec):
    """'key'|'key:auto' → None(모서리 색으로 자동), 'key:white|green|magenta|#rrggbb' → (r,g,b)."""
    name = spec.split(":", 1)[1] if ":" in spec else "auto"
    if name == "auto":
        return None
    if name in KEY_COLORS:
        return KEY_COLORS[name]
    h = name.lstrip("#")
    if len(h) != 6:
        raise ValueError("키 색은 auto|white|green|magenta|#rrggbb: %r" % spec)
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def remove_background(img, thr=12.0, key=None):
    """전경 마스크(bool HxW). 키 색(기본: 모서리 4곳 색, key=(r,g,b) 면 그 색)과 ΔE<thr 이고
    가장자리에서 연결된 영역만 배경. 키가 채도 높은 색(녹·마젠타)이면 전경 가장자리의 키 색 번짐도 지운다."""
    if img.mode in ("RGBA", "LA", "P"):
        rgba = np.asarray(img.convert("RGBA"))
        if rgba[..., 3].min() < 255:
            return rgba[..., 3] > 127
    rgb = np.asarray(img.convert("RGB"))
    h, w = rgb.shape[:2]
    p = max(2, min(h, w) // 80)
    if key is not None:
        keys = np.array([key], np.float64)
    else:
        keys = np.array([np.median(rgb[ys, xs].reshape(-1, 3), axis=0) for ys, xs in (
            (slice(0, p), slice(0, p)), (slice(0, p), slice(w - p, w)),
            (slice(h - p, h), slice(0, p)), (slice(h - p, h), slice(w - p, w)))])
    smooth = np.asarray(img.convert("RGB").filter(ImageFilter.BoxBlur(1)))
    lab = rgb_to_lab(smooth)
    key_labs = [rgb_to_lab(k) for k in keys]
    dist = np.min([np.sqrt(((lab - kl) ** 2).sum(-1)) for kl in key_labs], axis=0)
    cand = dist < thr
    f = max(1, min(h, w) // 200)
    hh, ww = h // f * f, w // f * f
    small = cand[:hh, :ww].reshape(hh // f, f, ww // f, f).all((1, 3))
    reach = np.zeros_like(small)
    reach[0, :], reach[-1, :], reach[:, 0], reach[:, -1] = (small[0, :], small[-1, :], small[:, 0], small[:, -1])
    reach &= small
    for _ in range(max(small.shape) * 4):
        nxt = dilate(reach) & small
        if (nxt == reach).all():
            break
        reach = nxt
    full = np.zeros_like(cand)
    full[:hh, :ww] = np.repeat(np.repeat(reach, f, 0), f, 1)
    for ys, xs in ((0, slice(None)), (-1, slice(None)), (slice(None), 0), (slice(None), -1)):
        full[ys, xs] |= cand[ys, xs]
    for _ in range(2 * f + 2):
        full = dilate(full) & cand
    fg = ~full
    sat = [kl for kl in key_labs if float(np.hypot(kl[1], kl[2])) > SATURATED_CHROMA]
    if sat and fg.any():
        # 배경과 맞닿은 전경 띠(폭 ≈ 해상도/250 px)에서 키 색 계열(ΔE<thr*3.5)로 번진 픽셀 제거
        spill = np.min([np.sqrt(((lab - kl) ** 2).sum(-1)) for kl in sat], axis=0) < thr * 3.5
        band = full.copy()
        for _ in range(max(2, min(h, w) // 250)):
            band = dilate(band, True)
        fg = fg & ~(band & spill)
    return fg


# ---------------------------------------------------------------- 격자 추정
def _edge_profiles(rgb):
    a = rgb.astype(np.float32)
    px = np.abs(np.diff(a, axis=1)).sum((0, 2))   # j: 열 j 와 j+1 사이 경계 (경계 좌표 j+1)
    py = np.abs(np.diff(a, axis=0)).sum((1, 2))
    return px, py


def _autocorr(p):
    n = len(p)
    x = p - p.mean()
    f = np.fft.rfft(x, 2 * n)
    ac = np.fft.irfft(f * np.conj(f))[:n]
    return ac / (n - np.arange(n))


def _comb(p, g, step=0.5):
    """격자 폭 g 의 빗살이 경계 프로파일 p 에 가장 잘 맞는 (점수, 오프셋)."""
    n = len(p)
    offs = np.arange(0, g, step)
    k = np.arange(0, int(n / g) + 2)
    pos = np.rint(offs[:, None] + g * k[None, :]).astype(int) - 1
    valid = (pos >= 0) & (pos < n)
    vals = np.where(valid, p[np.clip(pos, 0, n - 1)], 0).sum(1) / np.maximum(valid.sum(1), 1)
    i = int(vals.argmax())
    return float(vals[i]), float(offs[i])


def estimate_grid(rgb, g_fixed=None, gmin=2, gmax=64):
    """인접 픽셀 차 투영의 자기상관으로 격자 폭(실수)과 오프셋을 추정. conf 0~1."""
    rgb = np.asarray(rgb)
    px, py = _edge_profiles(rgb)
    k = np.array([0.25, 0.5, 0.25], np.float32)
    px, py = np.convolve(px, k, "same"), np.convolve(py, k, "same")
    n = min(len(px), len(py))
    gmax = min(gmax, max(gmin + 1, n // 4))
    conf, lag = 0.0, None
    if px.std() + py.std() > 0:
        ax, ay = _autocorr(px), _autocorr(py)
        r = (ax[:n] + ay[:n]) / max(ax[0] + ay[0], 1e-9)
        lags = [l for l in range(gmin, min(gmax, len(r) - 1))
                if r[l] > r[l - 1] and r[l] >= r[l + 1] and r[l] > 0]
        if lags:
            best = max(r[l] for l in lags)
            lag = next(l for l in lags if r[l] >= 0.6 * best)
            conf = float(r[lag])
    if g_fixed is not None:
        cands = [float(g_fixed)]
    elif lag is None:
        return Grid(float(gmin), 0.0, 0.0, 0.0)
    else:
        cands = list(np.arange(lag - 0.7, lag + 0.71, 0.02))
    best = None
    for g in cands:
        if g < gmin:
            continue
        sx, ox = _comb(px, g)
        sy, oy = _comb(py, g)
        if best is None or sx + sy > best[0]:
            best = (sx + sy, g, ox, oy)
    _, g, ox, oy = best
    return Grid(round(float(g), 3), float(ox % g), float(oy % g), conf)


# ---------------------------------------------------------------- 셀 다운스케일
def _edges(length, g, off):
    e = np.rint(off + g * np.arange(-1, int(length / g) + 3)).astype(int)
    e = np.clip(e, 0, length)
    keep = np.diff(e) > 0
    starts, ends = e[:-1][keep], e[1:][keep]
    return starts, ends


def cell_downscale(rgb, fg, core, grid, bbox, mode="mode"):
    """격자 셀마다 5비트 양자화 최빈색. bbox=(x0,y0,x1,y1) 와 겹치는 셀만 처리.
    반환 (cells RGB uint8, alpha bool). 셀은 fg 가 절반 이상이면 불투명."""
    h, w = fg.shape
    xs0, xs1 = _edges(w, grid.g, grid.ox)
    ys0, ys1 = _edges(h, grid.g, grid.oy)
    x0, y0, x1, y1 = bbox
    xi = np.where((xs1 > x0) & (xs0 < x1))[0]
    yi = np.where((ys1 > y0) & (ys0 < y1))[0]
    cells = np.zeros((len(yi), len(xi), 3), np.uint8)
    alpha = np.zeros((len(yi), len(xi)), bool)
    codes = ((rgb[..., 0] >> 3).astype(np.int32) << 10) | ((rgb[..., 1] >> 3).astype(np.int32) << 5) | (rgb[..., 2] >> 3)
    for cy, j in enumerate(yi):
        for cx, i in enumerate(xi):
            sl = (slice(ys0[j], ys1[j]), slice(xs0[i], xs1[i]))
            f = fg[sl]
            if f.mean() < 0.5:
                continue
            m = core[sl]
            if not m.any():
                m = f
            c = codes[sl][m]
            u, inv, cnt = np.unique(c, return_inverse=True, return_counts=True)
            b = int(cnt.argmax())
            sel = rgb[sl][m]
            cells[cy, cx] = sel.mean(0) if mode == "mean" else sel[inv.reshape(-1) == b].mean(0)
            alpha[cy, cx] = True
    return cells, alpha


# ---------------------------------------------------------------- 인덱스 맵 정리
def _bright_set(palette, n=2):
    return set(np.argsort(-rgb_to_lab(palette)[:, 0])[:n].tolist())


def _neighbor_stack(idx, alpha):
    h, w = idx.shape
    base = np.where(alpha, idx, -1)
    return np.stack([_shift(base, dy, dx, -1) for dy, dx in NB8])


def count_isolated(idx, alpha, palette):
    """같은 색 8-이웃이 0~1개인 불투명 픽셀 수(최밝은 2색 하이라이트 제외)."""
    nb = _neighbor_stack(idx, alpha)
    same = (nb == idx[None]).sum(0)
    bright = np.isin(idx, list(_bright_set(palette)))
    return int((alpha & (same <= 1) & ~bright).sum())


def remove_isolated(idx, alpha, palette, passes=2):
    idx = idx.copy()
    bright = _bright_set(palette)
    for _ in range(passes):
        nb = _neighbor_stack(idx, alpha)
        same = (nb == idx[None]).sum(0)
        target = alpha & (same <= 1) & ~np.isin(idx, list(bright))
        if not target.any():
            break
        best_c = np.full(idx.shape, -1)
        best_n = np.zeros(idx.shape, int)
        for c in np.unique(nb[nb >= 0]):
            n = (nb == c).sum(0)
            upd = n > best_n
            best_c[upd], best_n[upd] = c, n[upd]
        rep = target & (best_n >= 2) & (best_c != idx)
        idx[rep] = best_c[rep]
    return idx


_OPPOSITE = [(0, 1), (2, 3), (4, 7), (5, 6)]   # NB8 순서 기준 마주 보는 이웃 쌍


def majority_filter(idx, alpha, protect=(), passes=1):
    """3x3 다수결 정리. 같은 색 이웃이 0개(점)이거나, 2개이면서 마주 보지 않는(선이 아닌) 픽셀을
    주변 최빈색으로 바꾼다. protect 색(아웃라인)·투명 픽셀은 건드리지 않는다. 1px 선은 유지."""
    idx = idx.copy()
    protect = list(protect)
    for _ in range(passes):
        nb = _neighbor_stack(idx, alpha)
        same_m = nb == idx[None]
        own = same_m.sum(0)
        line = np.zeros(idx.shape, bool)
        for i, j in _OPPOSITE:
            line |= same_m[i] & same_m[j]
        best_c = np.full(idx.shape, -1)
        best_n = np.zeros(idx.shape, int)
        for c in np.unique(nb[nb >= 0]):
            n = (nb == c).sum(0)
            n = np.where(idx == c, 0, n)
            upd = n > best_n
            best_c[upd], best_n[upd] = c, n[upd]
        target = alpha & ~np.isin(idx, protect) & (
            ((own == 0) & (best_n >= 3)) | ((own == 2) & ~line & (best_n >= 5)))
        if not target.any():
            break
        idx[target] = best_c[target]
    return idx


def _label(keys, n8):
    """keys 가 같은 인접 픽셀끼리 연결 성분 라벨링. 반환 (labels, areas)."""
    h, w = keys.shape
    lab = np.full((h, w), -1, np.int32)
    areas = []
    nbs = NB8 if n8 else NB4
    for y in range(h):
        for x in range(w):
            if lab[y, x] >= 0:
                continue
            k, L = keys[y, x], len(areas)
            lab[y, x] = L
            q, n = deque([(y, x)]), 0
            while q:
                cy, cx = q.popleft()
                n += 1
                for dy, dx in nbs:
                    ny, nx = cy + dy, cx + dx
                    if 0 <= ny < h and 0 <= nx < w and lab[ny, nx] < 0 and keys[ny, nx] == k:
                        lab[ny, nx] = L
                        q.append((ny, nx))
            areas.append(n)
    return lab, np.array(areas)


def _neighbor_mode(idx, alpha, region):
    """region(bool) 에 닿은 불투명 이웃 중 영역 밖 색의 최빈값, 없으면 -1."""
    h, w = idx.shape
    ring = dilate(region) & ~region & alpha
    vals = idx[ring]
    return int(np.bincount(vals).argmax()) if len(vals) else -1


def remove_small_blobs(idx, alpha, min_area=2, palette=None):
    """면적 ≤ min_area 인 떠다니는 불투명 조각은 삭제, 같은 색 조각은 이웃 색에 병합,
    작은 투명 구멍은 메운다. 팔레트가 주어지면 최밝은 2색 하이라이트는 보존."""
    if min_area <= 0:
        return idx, alpha
    idx, alpha = idx.copy(), alpha.copy()
    bright = _bright_set(palette) if palette is not None else set()
    lab, areas = _label(alpha.astype(np.int8), True)
    for L in np.where(areas <= min_area)[0]:
        reg = lab == L
        if alpha[reg].all():
            alpha[reg] = False
        else:  # 투명 성분: 가장자리와 닿지 않는 작은 구멍만 메운다
            if not (reg[0].any() or reg[-1].any() or reg[:, 0].any() or reg[:, -1].any()):
                c = _neighbor_mode(idx, alpha, reg)
                if c >= 0:
                    idx[reg], alpha[reg] = c, True
    keys = np.where(alpha, idx, -1)
    lab, areas = _label(keys, False)
    for L in np.where(areas <= min_area)[0]:
        reg = lab == L
        y, x = np.argwhere(reg)[0]
        if keys[y, x] < 0 or keys[y, x] in bright:
            continue
        c = _neighbor_mode(idx, alpha, reg)
        if c >= 0:
            idx[reg] = c
    return idx, alpha


def add_outline(idx, alpha, color):
    ring = dilate(alpha) & ~alpha
    idx = idx.copy()
    idx[ring] = color
    return idx, alpha | ring


def _darkest_of(cand, lum):
    """cand (K,H,W) 후보 색 인덱스(-1=없음)에서 명도가 가장 낮은 것. 없으면 -1."""
    L = np.where(cand >= 0, lum[np.clip(cand, 0, None)], np.inf)
    pick = L.argmin(0)
    best = np.take_along_axis(cand, pick[None], 0)[0]
    return np.where(np.isfinite(L.min(0)), best, -1)


def add_selective_outline(idx, alpha, table, palette=None):
    """선택적 아웃라인(ART_BIBLE §3-2): 바깥 1px 링의 색 = 맞닿은 4방향 내부 픽셀이 속한 램프의 최암색.
    서로 다른 램프가 만나면 더 어두운 쪽. table = outline_table(palette)."""
    lum = _lum_of(table, palette)
    ring = dilate(alpha) & ~alpha
    base = np.where(alpha, idx, -1)
    cand = np.stack([np.where(_shift(base, dy, dx, -1) >= 0, table[np.clip(_shift(base, dy, dx, -1), 0, None)], -1)
                     for dy, dx in NB4])
    col = _darkest_of(cand, lum)
    out = idx.copy()
    out[ring] = col[ring]
    return out, alpha | ring


def _lum_of(table, palette=None):
    return rgb_to_lab(palette if palette is not None else load_palette())[:, 0]


def recolor_edge_outline(idx, alpha, table, palette=None, protect_dark=None):
    """원본이 이미 외곽선을 갖고 있을 때: 외곽 1px 를 안쪽(외곽 아닌) 이웃 픽셀의 램프 최암색으로 다시 칠한다.
    이미 최암색인 안쪽 이웃(두꺼운 외곽선의 2번째 줄)은 램프 판정에서 제외한다. 이웃이 없으면 자기 램프."""
    lum = _lum_of(table, palette)
    edge = alpha & ~_all_nb_alpha(alpha)
    inner = alpha & ~edge
    dark = set(np.unique(table).tolist()) if protect_dark is None else set(protect_dark)
    out = idx.copy()
    todo = edge.copy()
    for src in (np.where(inner & ~np.isin(idx, list(dark)), idx, -1), np.where(inner, idx, -1)):
        cand = np.stack([np.where(_shift(src, dy, dx, -1) >= 0, table[np.clip(_shift(src, dy, dx, -1), 0, None)], -1)
                         for dy, dx in NB8])
        col = _darkest_of(cand, lum)
        sel = todo & (col >= 0)
        out[sel] = col[sel]
        todo &= ~sel
    out[todo] = table[idx[todo]]
    return out


def limit_colors(idx, alpha, palette, cap, protect=()):
    """사용 색이 cap 개를 넘으면 가장 적게 쓰인 색을 CIELAB 최근접(남는 색 중)으로 병합. protect 색은 마지막까지 보존."""
    idx = idx.copy()
    protect = set(int(p) for p in protect)
    lab = rgb_to_lab(palette)
    while True:
        used, cnt = np.unique(idx[alpha], return_counts=True)
        if len(used) <= cap:
            return idx
        order = [i for i in np.argsort(cnt) if int(used[i]) not in protect] or list(np.argsort(cnt))
        victim = int(used[order[0]])
        rest = [int(u) for u in used if int(u) != victim]
        d = ((lab[rest] - lab[victim]) ** 2).sum(1)
        idx[alpha & (idx == victim)] = rest[int(d.argmin())]


def neon_ratio(idx, alpha, neon):
    """불투명 픽셀 중 네온색(P05·P25·P26·P19, ART_BIBLE §2.2-5) 비율."""
    n = int(alpha.sum())
    return float((alpha & np.isin(idx, list(neon))).sum()) / n if n else 0.0


def checker_quantize(cells, used, palette, band=(0.34, 0.66), max_de=34.0):
    """배경용 체커 디더(2단 이내): 이미 선택된 색(used 인덱스) 중 가장 가까운 두 색 사이의 위치 t 가 band 안이면
    (x+y) 짝수 칸만 두 번째 색. 두 색 거리가 max_de 를 넘으면(다른 색조) 디더하지 않는다."""
    h, w = cells.shape[:2]
    lab = rgb_to_lab(cells.reshape(-1, 3))
    pl = rgb_to_lab(palette[used])
    d = np.sqrt(((lab[:, None, :] - pl[None]) ** 2).sum(-1))
    o = np.argsort(d, axis=1)
    a, b = o[:, 0], (o[:, 1] if len(used) > 1 else o[:, 0])
    ab = pl[b] - pl[a]
    t = ((lab - pl[a]) * ab).sum(1) / np.maximum((ab ** 2).sum(1), 1e-9)
    near = np.sqrt((ab ** 2).sum(1)) <= max_de
    yy, xx = np.mgrid[0:h, 0:w]
    chk = ((yy + xx) % 2 == 0).reshape(-1)
    use_b = near & (t > band[0]) & (t < band[1]) & chk
    use_b |= near & (t >= band[1])
    pick = np.where(use_b, b, a)
    return np.asarray(used)[pick].reshape(h, w).astype(np.int32)


def _all_nb_alpha(alpha):
    out = np.ones_like(alpha)
    for dy, dx in NB4:
        out &= _shift(alpha, dy, dx, False)
    return out


# ---------------------------------------------------------------- 크기 맞춤
def resize_indices(idx, alpha, nw, nh):
    """상자 최빈값 리사이즈(축소) / 최근접(확대). 불투명 비율 ≥0.5 면 불투명."""
    h, w = idx.shape
    ys = np.minimum((np.arange(nh) * h) // nh, h - 1)
    ye = np.clip(-((-(np.arange(1, nh + 1) * h)) // nh), 1, h)
    xs = np.minimum((np.arange(nw) * w) // nw, w - 1)
    xe = np.clip(-((-(np.arange(1, nw + 1) * w)) // nw), 1, w)

    def box(a):
        ii = np.pad(a.astype(np.int32).cumsum(0).cumsum(1), ((1, 0), (1, 0)))
        return ii[ye][:, xe] - ii[ys][:, xe] - ii[ye][:, xs] + ii[ys][:, xs]

    area = (ye - ys)[:, None] * (xe - xs)[None, :]
    opaque = box(alpha)
    best_c = np.zeros((nh, nw), np.int32)
    best_n = np.full((nh, nw), -1)
    for c in np.unique(idx[alpha]):
        n = box(alpha & (idx == c))
        upd = n > best_n
        best_c[upd], best_n[upd] = c, n[upd]
    return best_c, opaque * 2 >= area


def fit_to_canvas(idx, alpha, size, margin, pad, mode, foot=None):
    """피사체 bbox 를 크롭해 캔버스(size) 안에 맞춘다. foot 이 있으면 피사체(+아웃라인 pad)의 맨 아래 행을
    y=foot 에 맞추고 위쪽 여백도 margin 을 지킨다(발 정렬, ART_BIBLE §4). 반환 (idx, alpha, scale)."""
    tw, th = size
    if mode == "cover":
        h, w = idx.shape
        want = tw / th
        if w / h > want:
            nw = int(round(h * want))
            x0 = (w - nw) // 2
            idx, alpha = idx[:, x0:x0 + nw], alpha[:, x0:x0 + nw]
        else:
            nh = int(round(w / want))
            y0 = (h - nh) // 2
            idx, alpha = idx[y0:y0 + nh], alpha[y0:y0 + nh]
        i2, a2 = resize_indices(idx, alpha, tw, th)
        return i2, a2, tw / idx.shape[1]
    ys, xs = np.where(alpha)
    idx, alpha = idx[ys.min():ys.max() + 1, xs.min():xs.max() + 1], alpha[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    h, w = idx.shape
    bw = max(1, int(tw * (1 - 2 * margin)) - 2 * pad)
    bh = max(1, int(th * (1 - 2 * margin)) - 2 * pad)
    if foot is not None:
        top = max(1, int(round(th * margin)))
        bh = max(1, foot + 1 - top - 2 * pad)
    s = min(bw / w, bh / h)
    if s >= 2:
        k = int(s)
        idx, alpha = np.kron(idx, np.ones((k, k), np.int32)), np.kron(alpha, np.ones((k, k), bool))
        s = float(k)
    else:   # 정수배가 2 미만이면 정수배(1배) 로는 캔버스가 비므로 최근접/상자최빈 리사이즈로 맞춘다
        idx, alpha = resize_indices(idx, alpha, max(1, min(bw, round(w * s))), max(1, min(bh, round(h * s))))
    out_i = np.zeros((th, tw), np.int32)
    out_a = np.zeros((th, tw), bool)
    h, w = idx.shape
    y0, x0 = (th - h) // 2, (tw - w) // 2
    if foot is not None:
        y0 = foot + 1 - pad - h
    out_i[y0:y0 + h, x0:x0 + w], out_a[y0:y0 + h, x0:x0 + w] = idx, alpha
    return out_i, out_a, s


# ---------------------------------------------------------------- 메인 파이프라인
def to_palette_image(idx, alpha, palette):
    pal = [255, 0, 255] + list(palette.flatten().tolist())
    out = Image.new("P", (idx.shape[1], idx.shape[0]), 0)
    out.putpalette(pal + [0] * (768 - len(pal)))
    out.putdata(np.where(alpha, idx + 1, 0).flatten().tolist())
    out.info["transparency"] = 0
    return out


def _parse_bg(bg, palette):
    """'none'|'key[:auto|white|green|magenta|#hex]'|'solid:#hex' → (모드, 팔레트 인덱스|None, 키색|None)."""
    if bg.startswith("solid:"):
        rgb = np.array([[int(bg.split("#")[-1][i:i + 2], 16) for i in (0, 2, 4)]], np.uint8)
        return "solid", int(nearest_palette(rgb, palette)[0]), None
    if bg == "key" or bg.startswith("key:"):
        return "key", None, parse_key(bg)
    if bg != "none":
        raise ValueError("bg 는 none|key[:auto|white|green|magenta|#hex]|solid:#hex 중 하나: %r" % bg)
    return "none", None, None


def _direct_cells(img, size):
    """배경·이벤트·타일: 격자 추정 없이 중앙 크롭 → 목표 크기 바이리니어 축소(ART_BIBLE §5.4 '바이리니어 후 mode')."""
    tw, th = size
    src = img.convert("RGB")
    W, H = src.size
    if W * th > H * tw:
        nw = int(round(H * tw / th))
        src = src.crop(((W - nw) // 2, 0, (W - nw) // 2 + nw, H))
    elif W * th < H * tw:
        nh = int(round(W * th / tw))
        src = src.crop((0, (H - nh) // 2, W, (H - nh) // 2 + nh))
    return np.asarray(src.resize((tw, th), Image.BILINEAR))


def pixelize_image(img, profile, grid=None, palette=None, outline=None, margin=None,
                   denoise=True, key_thr=12.0, merge=None, bg=None, kmeans=None, major=None,
                   cell=None, seed=0, smooth=None, smooth_passes=1, checker=None, max_colors=None):
    """PIL 이미지 → (팔레트 P 이미지, info dict). None 인 옵션은 프로필(profiles.json) 값."""
    if palette is None:
        palette = load_palette()
    prof = PROFILES[profile]
    outline = prof["outline"] if outline is None else outline
    margin = prof["margin"] if margin is None else margin
    merge = prof["merge"] if merge is None else merge
    kmeans = prof["kmeans"] if kmeans is None else kmeans
    major = prof["major"] if major is None else major
    cell = prof["cell"] if cell is None else cell
    smooth = prof.get("smooth", 0) if smooth is None else smooth
    checker = prof.get("checker", False) if checker is None else checker
    max_colors = prof.get("max_colors", 0) if max_colors is None else max_colors
    bg_mode, bg_idx, key_rgb = _parse_bg(prof["bg"] if bg is None else bg, palette)
    key_bg = bg_mode != "none"
    cover = prof["fit"] == "cover"
    table = outline_table(palette)
    outline_set = sorted(set(table.tolist()))
    ramps = load_ramps() if len(palette) == 32 else dict(neon=[])
    lum = rgb_to_lab(palette)[:, 0]

    if prof.get("direct"):
        cells = _direct_cells(img, prof["size"])
        cells = (cells >> 2) << 2   # 6비트로 줄여 고유 색 수 억제(팔레트 양자화 전 단계)
        alpha = np.ones(cells.shape[:2], bool)
        cells = smooth_cells(cells, alpha, smooth, smooth_passes)
        idx = adaptive_palette_map(merge_similar(cells, alpha, merge), alpha, palette, kmeans, seed)
        if checker:
            idx = checker_quantize(cells, np.unique(idx), palette)
        if major:
            idx = majority_filter(idx, alpha, set(), major)
        idx = remove_isolated(idx, alpha, palette, prof["iso"])
        if max_colors:
            idx = limit_colors(idx, alpha, palette, max_colors)
        out = to_palette_image(idx, alpha, palette)
        info = dict(profile=profile, size=list(out.size), grid=None, grid_source="direct", grid_conf=0.0,
                    native_cells=list(out.size), scale=1.0, outline="none", outline_colors=[],
                    isolated_before=0, isolated_after=count_isolated(idx, alpha, palette),
                    colors=int(len(np.unique(idx))), max_colors=max_colors, margin=0, bg=bg_mode,
                    kmeans=kmeans, merge=merge, major=major, cell="bilinear", smooth=smooth, checker=bool(checker),
                    foot=None, neon_ratio=round(neon_ratio(idx, alpha, ramps["neon"]), 4))
        info["warnings"] = ["neon %.0f%% > 10%%" % (100 * info["neon_ratio"])] if info["neon_ratio"] > 0.10 else []
        return out, info

    H, W = img.height, img.width
    src = img.convert("RGBA") if img.mode in ("RGBA", "LA", "P") else img.convert("RGB")
    fg = remove_background(src, key_thr, key_rgb) if key_bg else np.ones((H, W), bool)
    work = src.convert("RGB")
    if denoise:
        work = work.filter(ImageFilter.MedianFilter(3))
    rgb = np.asarray(work)

    # 격자
    default_g = prof["grid"] * min(H, W) / 1024.0
    est = estimate_grid(rgb)
    if grid is not None:
        gsrc, g = "user", float(grid)
    elif est.conf >= GRID_CONF_MIN:
        gsrc, g = "auto", est.g
    else:
        gsrc, g = "default", default_g
    if g != est.g:
        est = estimate_grid(rgb, g_fixed=g)._replace(conf=est.conf)
    gr = Grid(g, est.ox, est.oy, est.conf)

    # 전경 코어(번짐 제거용 침식) 와 bbox
    r = max(1, round(min(H, W) / 700))
    core = fg.copy()
    for _ in range(r if key_bg else 0):
        core = erode(core, True)
    if cover:
        bbox = (0, 0, W, H)
    else:
        opened = dilate(erode(fg, True), True) if key_bg else fg
        ys, xs = np.where(opened if opened.any() else fg)
        if len(ys) == 0:
            raise ValueError("피사체를 찾지 못했다(배경 제거 후 비어 있음)")
        bbox = (int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1)

    cells, alpha = cell_downscale(rgb, fg, core, gr, bbox, cell)
    cells = smooth_cells(cells, alpha, smooth, smooth_passes)
    idx = adaptive_palette_map(merge_similar(cells, alpha, merge), alpha, palette, kmeans, seed)
    native = idx.shape

    iso_before = count_isolated(idx, alpha, palette)
    if major:
        idx = majority_filter(idx, alpha, set(outline_set), major)
    idx = remove_isolated(idx, alpha, palette, prof["iso"])
    idx, alpha = remove_small_blobs(idx, alpha, prof["blob"], palette)
    if not alpha.any():
        raise ValueError("후처리 후 피사체가 남지 않았다")

    # 원본이 이미 어두운 외곽선을 갖고 있으면(경계의 60% 이상) 바깥에 또 두르지 않고 안쪽 경계를 램프 최암색으로 보정한다
    dark_like = set(outline_set) | set(np.where(lum < 12)[0].tolist())
    nat_edge = alpha & ~_all_nb_alpha(alpha)
    has_outline = bool(outline and nat_edge.any() and np.isin(idx[nat_edge], list(dark_like)).mean() >= 0.6)
    pad = 1 if outline and not has_outline else 0
    idx, alpha, scale = fit_to_canvas(idx, alpha, prof["size"], margin, pad, prof["fit"], prof.get("foot"))
    if not cover or prof["size"][0] < native[1]:
        if major:
            idx = majority_filter(idx, alpha, set(outline_set), 1)
        idx = remove_isolated(idx, alpha, palette, 1)
        idx, alpha = remove_small_blobs(idx, alpha, prof["blob"], palette)
    iso_after = count_isolated(idx, alpha, palette)

    outline_state = "none"
    if outline:
        if has_outline:
            idx = recolor_edge_outline(idx, alpha, table, palette)
            outline_state = "existing"
        else:
            idx, alpha = add_selective_outline(idx, alpha, table, palette)
            outline_state = "added"
    border = alpha & ~_all_nb_alpha(alpha)
    border_cols = sorted(set(idx[border].tolist())) if outline else []
    if max_colors:
        idx = limit_colors(idx, alpha, palette, max_colors, protect=border_cols)
    if bg_mode == "solid":
        idx = np.where(alpha, idx, bg_idx)
        alpha = np.ones_like(alpha)

    out = to_palette_image(idx, alpha, palette)
    nr = neon_ratio(idx, alpha, ramps["neon"])
    ys_, _ = np.where(alpha)
    info = dict(profile=profile, size=list(out.size), grid=gr.g, grid_source=gsrc,
                grid_conf=round(gr.conf, 3), native_cells=[int(native[1]), int(native[0])],
                scale=round(float(scale), 3), outline=outline_state, outline_colors=border_cols,
                isolated_before=iso_before, isolated_after=iso_after,
                colors=int(len(np.unique(idx[alpha]))), max_colors=max_colors, margin=margin, bg=bg_mode,
                kmeans=kmeans, merge=merge, major=major, cell=cell, smooth=smooth, checker=False,
                foot=prof.get("foot"), foot_actual=int(ys_.max()), neon_ratio=round(nr, 4))
    info["warnings"] = ["neon %.0f%% > 10%%" % (100 * nr)] if nr > 0.10 else []
    return out, info


def main(argv=None):
    ap = argparse.ArgumentParser(description="AI 이미지 → 팔레트 픽셀아트 PNG")
    ap.add_argument("input")
    ap.add_argument("output")
    ap.add_argument("--profile", required=True, choices=sorted(PROFILES))
    ap.add_argument("--mode", choices=["flat", "detail", "legacy"], default="flat",
                    help="flat: 군집 먼저·라벨 다수결 축소(얼룩 없음, 기본) / detail: 면적평균+Lab 최근접 / legacy: 격자 다수결+k-means")
    ap.add_argument("--crop-head", action="store_true", help="flat: 전신 마스터에서 머리+어깨를 잘라 만든다(--profile portrait)")
    ap.add_argument("--k", type=int, help="flat: 군집 수 K")
    ap.add_argument("--sigma", type=float, help="flat: 평탄화 강도(양방향 평균 Lab σ)")
    ap.add_argument("--median", type=int, help="flat: 메디안 창(홀수)")
    ap.add_argument("--sat", type=float, help="detail: 채도 보정 배율")
    ap.add_argument("--con", type=float, help="detail: 대비 보정 배율")
    ap.add_argument("--sharp", type=float, help="detail: 언샤프 세기")
    ap.add_argument("--tol", type=float, help="detail: 배경 키 RGB 거리 허용치")
    ap.add_argument("--grid", type=float, help="원본 픽셀 기준 격자 폭(미지정 시 자동 추정)")
    ap.add_argument("--palette", default=DEFAULT_PALETTE)
    ap.add_argument("--no-outline", action="store_true")
    ap.add_argument("--margin", type=float, help="캔버스 가장자리 여백 비율")
    ap.add_argument("--key-thr", type=float, default=12.0, help="배경 키 ΔE 임계")
    ap.add_argument("--merge", type=float, help="비슷한 셀 색 병합 ΔE(0=끔, 기본: 프로필)")
    ap.add_argument("--bg", help="none|key[:auto|white|green|magenta|#hex]|solid:#hex (기본: 프로필)")
    ap.add_argument("--checker", action="store_true", default=None, help="배경 체커 디더 2단 허용(bg/event 프로필)")
    ap.add_argument("--max-colors", type=int, help="최종 사용 색 수 상한(기본: 프로필, ART_BIBLE §2.2-3)")
    ap.add_argument("--kmeans", type=int, help="스프라이트별 군집 수 K(0=끔, 기본: 프로필)")
    ap.add_argument("--major", type=int, help="3x3 다수결 반복(기본: 프로필)")
    ap.add_argument("--smooth", type=float, help="셀 양방향 평활 ΔE 임계(0=끔, 기본: 프로필)")
    ap.add_argument("--cell", choices=["mode", "mean"], help="셀 대표색 방식(기본: 프로필)")
    ap.add_argument("--no-denoise", action="store_true")
    ap.add_argument("--ref", help="flat: 기준 이미지(trip32 PNG)의 상위 12색을 먼저 쓰는 참조 팔레트(같은 캐릭터 = 같은 색)")
    ap.add_argument("--preview", type=int, default=0, help="정수배 확대본도 저장(예: 4)")
    a = ap.parse_args(argv)
    if a.mode == "flat":
        import flat
        prof = dict(PROFILES[a.profile])
        if a.no_outline:
            prof["outline"] = False
        if a.max_colors:
            prof["max_colors"] = a.max_colors
        params = {k: v for k, v in dict(sat=a.sat, con=a.con, tol=a.tol, k=a.k, sigma=a.sigma, median=a.median,
                                        checker=a.checker).items() if v is not None}
        if a.ref:
            params["ref_palette"] = flat.ref_palette_from_image(Image.open(a.ref), load_palette(a.palette))
        src = Image.open(a.input)
        if a.crop_head:
            src = flat.head_crop(src, params)
            prof["foot"] = None
            prof["face_rows"] = 0.75
            prof["cut_bottom"] = True
            prof["size"] = list(prof["size"])
        out, info = flat.pixelize_flat(src, prof, load_palette(a.palette), params)
        info["profile"] = a.profile
        info.pop("_ref", None)
    elif a.mode == "detail":
        import detail
        prof = dict(PROFILES[a.profile])
        if a.no_outline:
            prof["outline"] = False
        if a.max_colors:
            prof["max_colors"] = a.max_colors
        params = {k: v for k, v in dict(sat=a.sat, con=a.con, sharp=a.sharp, tol=a.tol).items() if v is not None}
        out, info = detail.pixelize_detail(Image.open(a.input), prof, load_palette(a.palette), params)
        info["profile"] = a.profile
    else:
        out, info = pixelize_image(Image.open(a.input), a.profile, grid=a.grid,
                                   palette=load_palette(a.palette), outline=False if a.no_outline else None,
                                   margin=a.margin, denoise=not a.no_denoise, key_thr=a.key_thr, merge=a.merge,
                                   smooth=a.smooth, bg=a.bg, kmeans=a.kmeans, major=a.major, cell=a.cell,
                                   checker=a.checker, max_colors=a.max_colors)
    out.save(a.output, optimize=True)
    if a.preview > 1:
        base, ext = os.path.splitext(a.output)
        rgba = out.convert("RGBA")
        rgba.resize((rgba.width * a.preview, rgba.height * a.preview), Image.NEAREST).save(
            "%s_x%d%s" % (base, a.preview, ext))
    print(json.dumps(info, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
