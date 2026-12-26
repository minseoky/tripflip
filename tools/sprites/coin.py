#!/usr/bin/env python3
"""코인 몸체 시트 (ART_BIBLE §5) → assets/coins/coin_body*.png

- coin_body.png        : 32×32 × 13 프레임(f0~f12). 앞면 계열(주황/노랑) / 뒷면 계열(시안) 몸체. 엠블럼은 엔진이 얹는다.
- coin_body_edge.png   : 같은 13 프레임 × 6 행(무지개 위상 0~5). 에지 띠만 무지개로 순환. (416×192)
- coin_body_curse.png  : 저주 코인 몸체(마젠타 계열, 앞/뒤 공통). 13 프레임.
- coin_body_off.png    : 비활성(던질 수 없음) — mauve 램프 치환. 13 프레임.
- 미리보기: out/art/coin_spin_preview.png, 프레임 시트 out/art/coin_body_sheet.png

모델: 지름 32 원판(중심 15.5), 두께 4px. 가로축 회전(§5.3).
 셰이딩은 하드 셀: 광원 좌상단. 림에 하이라이트(좌상)·그림자(우하), 필드에 좌상 광택 띠 + 우하 그림자 초승.
 앞면 림에는 8방향 톱니(☀ 광선 암시), 뒷면 림은 매끈 + 3점(☾ 암시)으로 색 없이도 구분한다.
"""
import math
import os
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pxlib  # noqa: E402
from pxlib import PAL, ROOT  # noqa: E402

S = 32
CX = CY = 15.5
R = 15.85         # 반지름(픽셀 중심 판정으로 지름 32 가 되도록 15.5 보다 약간 크게)
THICK = 4         # 에지 두께
RAINBOW = [9, 24, 27, 17, 13, 20]   # magenta_3 orange_3 yellow_3 lime_3 cyan_3 violet_3

# 팔레트 번호(T##)
T = dict(void=0, midnight=1, indigo=2, deep_purple=3, ultra_dark=4, plum=5, ink_purple=6, magenta_1=7,
         magenta_2=8, magenta_3=9, magenta_4=10, cyan_1=11, cyan_2=12, cyan_3=13, cyan_4=14,
         lime_1=15, lime_2=16, lime_3=17, lime_4=18, violet_2=19, violet_3=20, violet_4=21,
         orange_1=22, orange_2=23, orange_3=24, orange_4=25, yellow_2=26, yellow_3=27, yellow_4=28,
         mauve_1=29, mauve_2=30, white=31)

# 면 팔레트: o 외곽선, rim 림, rim_hi 림 하이라이트, rim_lo 림 그림자, f 필드, f_lo 필드 그림자, f_hi 필드 광택
SKINS = {
    "heads": dict(o=T["plum"], rim=T["yellow_3"], rim_hi=T["yellow_4"], rim_lo=T["yellow_2"],
                  f=T["orange_3"], f_lo=T["orange_2"], f_hi=T["yellow_4"], edge=(T["mauve_1"], T["mauve_2"])),
    "tails": dict(o=T["ultra_dark"], rim=T["cyan_3"], rim_hi=T["cyan_4"], rim_lo=T["cyan_2"],
                  f=T["cyan_2"], f_lo=T["cyan_1"], f_hi=T["cyan_4"], edge=(T["mauve_1"], T["mauve_2"])),
    "curse": dict(o=T["ink_purple"], rim=T["magenta_2"], rim_hi=T["magenta_3"], rim_lo=T["magenta_1"],
                  f=T["violet_2"], f_lo=T["ultra_dark"], f_hi=T["violet_3"], edge=(T["magenta_1"], T["magenta_2"])),
}


def _ell(rx, ry, cy=CY):
    """픽셀 중심이 타원 안에 있는지 (S×S bool). 반지름이 0 이하면 전부 False."""
    ys, xs = np.mgrid[0:S, 0:S]
    if rx <= 0 or ry <= 0:
        return np.zeros((S, S), bool)
    return ((xs - CX) / rx) ** 2 + ((ys - cy) / ry) ** 2 <= 1.0


def _erode(m):
    """4-이웃 침식(가장자리 밖은 False)."""
    p = np.pad(m, 1, constant_values=False)
    return m & p[:-2, 1:-1] & p[2:, 1:-1] & p[1:-1, :-2] & p[1:-1, 2:]


# 표(§5.3)대로의 정수 값. ry: 면 세로 반지름(정수 근사), band: 띠 높이
TABLE = {
    0: ("heads", R, 0, None), 1: ("heads", R * 0.866, 2, "up"), 2: ("heads", R * 0.5, 3, "up"), 3: ("edge", 0, 4, "all"),
    4: ("tails", R * 0.5, 3, "up"), 5: ("tails", R * 0.866, 2, "up"), 6: ("tails", R, 0, None),
    7: ("tails", R * 0.866, 2, "down"), 8: ("tails", R * 0.5, 3, "down"), 9: ("edge", 0, 4, "all"),
    10: ("heads", R * 0.5, 3, "down"), 11: ("heads", R * 0.866, 2, "down"),
}


def _frame_masks(k):
    """프레임 k 의 면 마스크 F, 에지 마스크 E, 전체 실루엣 M (S×S bool)와 face_cy."""
    kind, ry, band, side = TABLE[k]
    if kind == "edge":
        h = THICK + 2                       # 외곽선 포함 6 행
        y0 = int(CY - h / 2 + 0.5)
        M = np.zeros((S, S), bool)
        M[y0:y0 + h, 0:S] = True
        return np.zeros((S, S), bool), M.copy(), M, CY
    # 면 타원을 band 만큼 가까운 쪽으로 밀어 실루엣 전체를 가운데 정렬
    shift = band / 2.0 * (-1 if side == "up" else 1) if band else 0.0
    # 가까운 쪽 = 에지 띠가 보이는 쪽. 띠가 위면 면은 아래로(+shift), 띠가 아래면 면은 위로.
    fcy = CY - shift
    F = _ell(R, ry, fcy)
    M = F.copy()
    if band:
        step = -1 if side == "up" else 1
        for i in range(1, band + 1):
            M |= _ell(R, ry, fcy + step * i)
    E = M & ~F
    return F, E, M, fcy


def render(k, skin, rainbow_phase=None, edge_cols=None):
    """프레임 k 를 인덱스 배열(0..31, 투명 -1)로 렌더.
    층: 외곽선(실루엣 침식) → 림 2px → 홈 1px(안쪽 그림자 링) → 필드. 광원 좌상단."""
    kind, ry, band, side = TABLE[k]
    P = SKINS[skin]
    out = -np.ones((S, S), int)
    F, E, M, fcy = _frame_masks(k)
    ecols = edge_cols or P["edge"]

    def edge_color(i):
        if rainbow_phase is not None:
            return RAINBOW[(i + rainbow_phase) % 6]
        return ecols[i % len(ecols)]

    if kind == "edge":
        ys = np.where(M[:, S // 2])[0]
        y0, y1 = ys[0], ys[-1]
        for x in range(S):
            out[y0, x] = P["o"]
            out[y1, x] = P["o"]
            for i in range(THICK):
                out[y0 + 1 + i, x] = edge_color(i)
        for yy in (y0, y1):
            out[yy, 0] = out[yy, S - 1] = -1
        for yy in range(y0 + 1, y1):
            out[yy, 0] = out[yy, S - 1] = P["o"]
        return out

    outline = M & ~_erode(M)
    out[M] = P["o"]
    vs = abs(math.cos(math.radians(30 * k)))
    ys, xs = np.mgrid[0:S, 0:S]
    ang = np.degrees(np.arctan2(-(ys - fcy), xs - CX)) % 360   # 90° = 위

    # 에지(두께) 띠: 면 타원 바깥. 면에서 먼 줄일수록 i 증가
    if band:
        for y in range(S):
            for x in range(S):
                if E[y, x] and not outline[y, x]:
                    fy = np.where(F[:, x])[0]
                    if not len(fy):
                        continue
                    d = (fy[0] - y) if side == "up" else (y - fy[-1])
                    out[y, x] = edge_color(max(0, d - 1))

    Fi = F & ~outline
    # 면이 아래/위로 겹치는 에지 띠와 면의 경계도 외곽선으로 구분
    if band:
        Fo = F & ~_erode(F)
        out[Fo] = P["o"]
        Fi = F & ~Fo
    if not Fi.any():
        return out
    a_rim = 2.0
    rim_v = max(1.0, 2.0 * vs)
    in_rim = _ell(R - a_rim, max(ry - rim_v, 0.45), fcy)
    in_groove = _ell(R - a_rim - 1.0, max(ry - rim_v - max(1.0, vs), 0.3), fcy)
    rim = Fi & ~in_rim
    groove = Fi & in_rim & ~in_groove
    field = Fi & in_groove
    out[rim] = P["rim"]
    out[rim & (ang > 95) & (ang < 215)] = P["rim_hi"]
    out[rim & ((ang > 290) | (ang < 15))] = P["rim_lo"]
    out[groove] = P["f_lo"]
    out[field] = P["f"]
    # 필드 우하 그림자 초승: 위·왼쪽으로 치우친 타원 바깥
    crescent = field & ~_ell(R - 4.2, max(ry - rim_v - max(1.0, vs) - 1.2, 0.3), fcy - 0.7 * vs) & ((ang > 285) | (ang < 25))
    out[crescent] = P["f_lo"]
    # 좌상 광택: 필드 안쪽 호 1px + 쉼표 점
    if vs > 0.6:
        gl = field & ~_ell(R - 4.2, max(ry - rim_v - max(1.0, vs) - 1.2, 0.3), fcy) & (ang > 115) & (ang < 195)
        out[gl] = P["f_hi"]
    # 종류 표식(색 없이 구분): 앞면 = 림에 8방향 톱니 / 뒷면 = 림에 점 3개
    if vs > 0.55:
        angs = range(0, 360, 45) if skin == "heads" else (330, 0, 30)
        for a in angs:
            px = int(round(CX + (R - 1.5) * math.cos(math.radians(a))))
            py = int(round(fcy - (ry - 1.0 * vs - 0.5) * math.sin(math.radians(a))))
            if 0 <= px < S and 0 <= py < S and rim[py, px] and out[py, px] != P["rim_hi"]:
                out[py, px] = P["rim_lo"] if skin == "heads" else P["rim_hi"]
    return out


def to_img(idx):
    im = Image.new("RGBA", idx.shape[::-1], (0, 0, 0, 0))
    px = im.load()
    for y in range(idx.shape[0]):
        for x in range(idx.shape[1]):
            if idx[y, x] >= 0:
                r, g, b = PAL[idx[y, x]]
                px[x, y] = (r, g, b, 255)
    return im


def standing(rainbow_phase=None, edge_cols=None, skin="heads"):
    """f12: 세워진 코인. 폭 6(외곽선 + 두께 4 줄무늬) × 높이 30, 위·아래 둥근 캡."""
    out = -np.ones((S, S), int)
    P = SKINS[skin]
    ecols = edge_cols or P["edge"]

    def ec(i):
        return RAINBOW[(i + rainbow_phase) % 6] if rainbow_phase is not None else ecols[i % len(ecols)]
    x0, y0, y1 = 13, 1, 30
    for y in range(y0, y1 + 1):
        for x in range(x0, x0 + 6):
            out[y, x] = P["o"]
    for y in range(y0 + 1, y1):
        for i in range(4):
            out[y, x0 + 1 + i] = ec(i)
    for x in (x0, x0 + 5):
        out[y0, x] = -1
        out[y1, x] = -1
    for i in range(4):          # 캡: 림색 하이라이트(위) / 그림자(아래)
        out[y0 + 1, x0 + 1 + i] = P["rim_hi"]
        out[y0 + 2, x0 + 1 + i] = P["rim"] if rainbow_phase is None else ec(i)
        out[y1 - 1, x0 + 1 + i] = P["rim_lo"]
    return out


def sheet(skin_mode, rainbow_phase=None, standing_skin=None):
    """13 프레임 가로 시트 RGBA (416×32). skin_mode: 'normal' | 'curse' """
    frames = []
    for k in range(12):
        kind = TABLE[k][0]
        if skin_mode == "curse":
            sk = "curse"
        else:
            sk = "heads" if kind == "heads" else ("tails" if kind == "tails" else "heads")
        if kind == "edge":
            sk = "curse" if skin_mode == "curse" else "heads"
        frames.append(to_img(render(k, sk, rainbow_phase)))
    frames.append(to_img(standing(rainbow_phase, skin="curse" if skin_mode == "curse" else "heads")))
    sh = Image.new("RGBA", (S * 13, S), (0, 0, 0, 0))
    for i, f in enumerate(frames):
        sh.alpha_composite(f, (i * S, 0))
    return sh


def mauve_swap(im):
    """비활성 몸체: 모든 램프를 mauve 램프로 치환(명도 순서 유지)."""
    L = [0.0] * 32
    for i, (r, g, b) in enumerate(PAL):
        L[i] = 0.2126 * r + 0.7152 * g + 0.0722 * b
    ramp = [T["ink_purple"], T["mauve_1"], T["mauve_2"], T["white"]]
    rl = [L[i] for i in ramp]
    out = im.copy()
    px = out.load()
    pal_idx = {PAL[i]: i for i in range(32)}
    for y in range(out.height):
        for x in range(out.width):
            r, g, b, a = px[x, y]
            if not a:
                continue
            l = L[pal_idx[(r, g, b)]]
            # 4 단계로 양자화(외곽선=ink, 어두움=mauve_1, 중간=mauve_2, 밝음=mauve_2/white 아주 밝은 것만)
            if l < 40:
                n = ramp[0]
            elif l < 120:
                n = ramp[1]
            elif l < 235:
                n = ramp[2]
            else:
                n = ramp[2]
            px[x, y] = PAL[n] + (255,)
    return out


def meta(path, id_, size, frames, rows=1):
    import json
    with open(path[:-4] + ".json", "w", encoding="utf-8") as f:
        json.dump({"id": id_, "kind": "coin", "size": size, "frames": frames, "rows": rows, "fps": 12}, f, ensure_ascii=False)


def build():
    d = os.path.join(ROOT, "assets", "coins")
    os.makedirs(d, exist_ok=True)
    norm = sheet("normal")
    pxlib.save(norm, os.path.join(d, "coin_body.png"))
    meta(os.path.join(d, "coin_body.png"), "coin_body", [32, 32], 13)
    # 에지 무지개 6 위상 × 13 프레임
    edge = Image.new("RGBA", (S * 13, S * 6), (0, 0, 0, 0))
    for p in range(6):
        edge.alpha_composite(sheet("normal", rainbow_phase=p), (0, p * S))
    pxlib.save(edge, os.path.join(d, "coin_body_edge.png"))
    meta(os.path.join(d, "coin_body_edge.png"), "coin_body_edge", [32, 32], 13, rows=6)
    curse = sheet("curse")
    pxlib.save(curse, os.path.join(d, "coin_body_curse.png"))
    meta(os.path.join(d, "coin_body_curse.png"), "coin_body_curse", [32, 32], 13)
    off = mauve_swap(norm)
    pxlib.save(off, os.path.join(d, "coin_body_off.png"))
    meta(os.path.join(d, "coin_body_off.png"), "coin_body_off", [32, 32], 13)
    return norm, edge, curse, off


if __name__ == "__main__":
    n, e, c, o = build()
    sh = pxlib.contact_sheet([n.crop((i * S, 0, i * S + S, S)) for i in range(13)] +
                             [c.crop((i * S, 0, i * S + S, S)) for i in range(13)] +
                             [o.crop((i * S, 0, i * S + S, S)) for i in range(13)] +
                             [e.crop((i * S, 2 * S, i * S + S, 3 * S)) for i in range(13)],
                             labels=["f%d" % (i % 13) for i in range(52)], scale=5, cols=13, bg=PAL[2] + (255,))
    os.makedirs(os.path.join(ROOT, "out", "art"), exist_ok=True)
    sh.save(os.path.join(ROOT, "out", "art", "coin_body_sheet.png"))
    print("ok")
