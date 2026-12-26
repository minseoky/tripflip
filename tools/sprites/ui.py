#!/usr/bin/env python3
"""UI 에셋 생성(A2): 9-slice 프레임·버튼·게이지·슬롯·커서·컨트롤·토스트·배지·포스터·주머니·모닥불 → assets/ui/*.png (+ .json)
실행: python3 tools/sprites/ui.py   (결정론, 재실행 가능)  /  시트: out/art/ui_sheet.png
모든 색은 trip32 인덱스. 규칙: ART_BIBLE §7 · §3.
"""
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from uikit import *  # noqa: F401,F403,E402
import uikit as K  # noqa: E402

OUT = []  # (id, Idx) 시트용


def emit(idx, aid, kind="ui", frames=1, sub="ui", **extra):
    save_asset(idx, sub, aid, kind, frames, **extra)
    OUT.append((aid, idx))


# ───────────────────────── 9-slice 프레임 ─────────────────────────
def ring_frame(rings, fill, lit=None, dark=None, hi=None, size=24, ins=(4, 2, 1, 1), center_clear=False):
    """rings: 바깥→안 1px 링 색 목록. lit/dark: 채움 안쪽 윗·왼쪽/아랫·오른쪽 1px 베벨. hi: 좌상단 코너 하이라이트 2px."""
    m = rounded_mask(size, size, ins)
    im = Idx(size, size)
    cur = m
    ring_masks = []
    for c in rings:
        e = erode(cur)
        r = cur & ~e
        im.fill_mask(r, c)
        ring_masks.append(r)
        cur = e
    if not center_clear:
        im.fill_mask(cur, fill)
        rm = ~cur
        if lit is not None:
            top = cur & shift(rm, 0, 1)  # 위가 링
            left = cur & shift(rm, 1, 0)
            im.fill_mask(top | left, lit)
        if dark is not None:
            bot = cur & shift(rm, 0, -1)
            right = cur & shift(rm, -1, 0)
            im.fill_mask((bot | right) & ~(top | left) if lit is not None else (bot | right), dark)
    if hi is not None:
        last = ring_masks[-1]
        pts = sorted(zip(*np.nonzero(last)), key=lambda p: (p[0] + p[1], p[0]))
        # 코너 곡선 부분(좌상 8×8 안)의 가장 위·왼쪽 2픽셀 바로 안쪽 링 픽셀을 밝힌다
        cand = [p for p in pts if p[0] < 8 and p[1] < 8 and p[0] > 0 and p[1] > 0]
        for (y, x) in cand[:2]:
            im.a[y, x] = hi
    return im


FRAMES = {
    # id: (rings, fill, lit, dark, hi)
    "ui_frame_panel": ([DEEP, VI2], MIDNIGHT, INDIGO, VOID, VI3),
    "ui_frame_popup": ([INK, VI3, ULTRA], INDIGO, DEEP, MIDNIGHT, VI4),
    "ui_frame_tooltip": ([INK, MAU1], VOID, MIDNIGHT, None, MAU2),
    "ui_frame_neon": ([VI3, DEEP], INDIGO, None, MIDNIGHT, VI4),
    "ui_frame_dark": ([INK, DEEP], VOID, MIDNIGHT, None, ULTRA),
    "ui_frame_warm": ([YE3, OR1], INDIGO, None, MIDNIGHT, YE4),
    "ui_frame_cool": ([CY3, CY1], INDIGO, None, MIDNIGHT, CY4),
    "ui_frame_danger": ([OR3, OR1], INDIGO, None, MIDNIGHT, OR4),
}
FRAME_DESC = {
    "ui_frame_panel": "일반 패널·대화창", "ui_frame_popup": "팝업·모달(3중 테두리)", "ui_frame_tooltip": "툴팁(가장 어두운 바탕, 텍스트 대비 최대)",
    "ui_frame_neon": "강조·선택된 패널", "ui_frame_dark": "어두운 오버레이 패널(HUD 띠·더미 목록)",
    "ui_frame_warm": "앞면·골드·상점", "ui_frame_cool": "뒷면·방어", "ui_frame_danger": "배드 트립 경고·저주(코너 해저드 무늬)",
}


def make_frames():
    for aid, (rings, fill, lit, dark, hi) in FRAMES.items():
        im = ring_frame(rings, fill, lit, dark, hi)
        if aid == "ui_frame_danger":
            # 코너 영역(0~7, 16~23)의 바깥 링을 orange_3/orange_1 2-2 교대(해저드), 가운데(8~15)는 단색 유지
            m = rounded_mask(24, 24)
            ring = m & ~erode(m)
            ys, xs = np.nonzero(ring)
            for y, x in zip(ys, xs):
                on_edge_mid = (8 <= x <= 15) or (8 <= y <= 15)
                if on_edge_mid:
                    continue
                if ((x + y) // 2) % 2 == 1:
                    im.a[y, x] = OR1
        emit(im, aid, slice=8, desc=FRAME_DESC[aid])


# ───────────────────────── 버튼 ─────────────────────────
def button(state):
    """24×24, 9-slice(코너 8). 가운데 8행/8열은 균일(늘어남)."""
    m = rounded_mask(24, 24, (4, 2, 1, 1))
    im = Idx(24, 24)
    outline = m & ~erode(m)
    inner = erode(m)
    im.fill_mask(outline, INK)
    body = {"normal": VI2, "hover": VI2, "pressed": ULTRA, "disabled": DEEP}[state]
    hi1 = {"normal": VI3, "hover": VI4, "pressed": DEEP, "disabled": ULTRA}[state]
    sh = {"normal": ULTRA, "hover": ULTRA, "pressed": VI2, "disabled": INDIGO}[state]
    im.fill_mask(inner, body)
    ys = np.arange(24)[:, None] * np.ones((1, 24), int)
    xs = np.ones((24, 1), int) * np.arange(24)[None, :]
    # 위쪽 2행 하이라이트(코너 안에서만, 가운데는 8행 균일 위해 상단 1~2행·하단 21~22행)
    top = inner & (ys <= 2)
    bot = inner & (ys >= 21)
    im.fill_mask(top, hi1)
    if state != "pressed":
        im.fill_mask(bot, sh)
    else:
        im.fill_mask(inner & (ys <= 1), INK)  # 눌림: 위에서 눌려 들어간 그림자
        im.fill_mask(inner & (ys == 2), DEEP)
    # 좌측 1px 밝은 모서리
    if state in ("normal", "hover"):
        left = inner & (xs == 1) & (ys >= 3) & (ys <= 20)
        im.fill_mask(left, hi1 if state == "normal" else hi1)
    if state == "hover":
        # 호버: 안쪽 1px 링 yellow_3 (선택·강조색)
        r2 = inner & ~erode(inner)
        im.fill_mask(r2, YE3)
    if state == "disabled":
        im.fill_mask(outline, MAU1)  # 비활성: 외곽선을 회보라로(윤곽이 남아 버튼임을 알림)
    return im


def make_buttons():
    states = ["normal", "hover", "disabled", "pressed"]  # 렌더러 BUTTON_STATES 순서(앞 3개) 유지 + pressed 추가
    sheet = hstack([button(s) for s in states])
    emit(sheet, "ui_button", frames=4, slice=8, states=states,
         desc="9-slice 버튼 4상태(normal·hover·disabled·pressed). 눌림은 라벨을 1px 아래로")


# ───────────────────────── 가로 게이지(8×8 ×2: 바탕/채움) ─────────────────────────
def bar_bg():
    m = rounded_mask(8, 8, (2, 1))
    im = Idx(8, 8)
    im.fill_mask(m & ~erode(m), INK)
    inner = erode(m)
    im.fill_mask(inner, MIDNIGHT)
    ys = np.arange(8)[:, None] * np.ones((1, 8), int)
    im.fill_mask(inner & (ys == 1), VOID)  # 안쪽 윗 그림자
    return im


def bar_fill(hi, main, shade):
    im = Idx(8, 8)
    im.rect(0, 0, 8, 8, main)
    im.rect(0, 0, 8, 1, hi)
    im.rect(0, 7, 8, 1, shade)
    im.a[0, 0] = -1
    im.a[7, 0] = -1
    im.a[0, 7] = hi
    im.a[7, 7] = shade
    # 왼쪽 모서리 2px 둥글림: (0,0),(0,7) 투명, (1,0) hi 유지
    return im


BARS = {
    "ui_bar_hp": (OR3, OR2, OR1, "체력(orange_2 계열)"),
    "ui_bar_block": (CY4, CY3, CY1, "방어도(cyan_3)"),
    "ui_bar_mojo": (VI4, VI3, VI2, "모조(violet_3)"),
    "ui_bar_luck": (YE4, YE3, YE2, "행운(yellow_3)"),
    "ui_bar_trip": (MAG4, MAG3, MAG2, "트립 가로형 보조 게이지(magenta_3)"),
}


def make_bars():
    bg = bar_bg()
    for aid, (hi, main, shade, desc) in BARS.items():
        emit(hstack([bg, bar_fill(hi, main, shade)]), aid, frames=2, slice=[3, 2], desc=desc + " — 바탕 slice 3 / 채움 slice 2, 채움은 (x+1,y+1,w-2,h-2)")
    # 슬라이더 트랙은 같은 규격(채움 cyan_3)
    emit(hstack([bg, bar_fill(CY4, CY3, CY1)]), "ui_slider_track", frames=2, slice=[3, 2], desc="슬라이더 트랙(바탕/채움)")


# ───────────────────────── 트립 게이지(세로 12칸) ─────────────────────────
TG_W, TG_H = 24, 116
CELL_W, CELL_H, PITCH = 10, 8, 9
FX0 = 6                      # 프레임 x 시작(왼쪽 6px = 안전선 포인터 자리)
FW = 16
FY0 = 2
CELL_X = FX0 + 3
CELL_TOP0 = FY0 + 3          # 12번째 칸(맨 위) 윗변 y


def cell_y(k):
    """k = 0(맨 아래)~11(맨 위)."""
    return CELL_TOP0 + (11 - k) * PITCH


def cell_img(hi, main, shade, glitch=False):
    im = Idx(CELL_W, CELL_H)
    im.rect(0, 0, CELL_W, CELL_H, main)
    im.rect(1, 0, CELL_W - 2, 1, hi)
    im.rect(1, 1, 3, 1, hi)
    im.rect(0, CELL_H - 1, CELL_W, 1, shade)
    for (x, y) in ((0, 0), (CELL_W - 1, 0), (0, CELL_H - 1), (CELL_W - 1, CELL_H - 1)):
        im.a[y, x] = -1
    if glitch:
        # 글리치: 가운데 행 2px 높이 슬라이스를 오른쪽으로 2px 밀고 빈 곳은 white 점
        row = im.a[3:5].copy()
        im.a[3:5, 2:] = row[:, :-2]
        im.a[3:5, :2] = WHITE
    return im


# stage s0~s3 : (안전칸 색, 위험칸 색)
HEAT = [
    ((CY4, CY3, CY1), (MAG4, MAG3, MAG2)),
    ((CY4, CY3, CY1), (MAG4, MAG3, MAG2)),
    ((VI4, VI3, VI2), (OR4, OR3, OR2)),
    ((MAG4, MAG3, MAG2), (YE4, OR3, OR2)),
]


def trip_cells():
    frames = []
    for s in range(4):
        frames.append(cell_img(*HEAT[s][0]))
    for s in range(4):
        frames.append(cell_img(*HEAT[s][1], glitch=(s == 3)))
    return hstack(frames)


def trip_bg(safe):
    im = Idx(TG_W, TG_H)
    # 프레임
    fh = 1 + 2 + PITCH * 12 - 1 + 2 + 1
    box = np.zeros((TG_H, TG_W), bool)
    box[FY0:FY0 + fh, FX0:FX0 + FW] = True
    box = box & shift(np.ones_like(box), 0, 0)
    corner = [(FX0, FY0), (FX0 + FW - 1, FY0), (FX0, FY0 + fh - 1), (FX0 + FW - 1, FY0 + fh - 1)]
    for (x, y) in corner:
        box[y, x] = False
    im.fill_mask(box & ~erode(box), INK)
    inner = erode(box)
    im.fill_mask(inner, MIDNIGHT)
    # 안쪽 2번째 링(차분한 보라)
    inner2 = erode(inner)
    im.fill_mask(inner & ~inner2, DEEP)
    # 칸 바탕: 안전 구간은 어두운 인디고, 위험 구간은 해저드 대각선(plum/ink) + 글리치 조각
    for k in range(12):
        y0 = cell_y(k)
        danger = k >= safe
        for yy in range(CELL_H):
            for xx in range(CELL_W):
                x, y = CELL_X + xx, y0 + yy
                if danger:
                    c = PLUM if ((x + y) // 3) % 2 == 0 else INK
                else:
                    c = INDIGO if yy % 2 == 0 else MIDNIGHT
                    c = INDIGO
                im.set(x, y, c)
        for (x, y) in ((0, 0), (CELL_W - 1, 0), (0, CELL_H - 1), (CELL_W - 1, CELL_H - 1)):
            im.set(CELL_X + x, y0 + y, MIDNIGHT if not danger else INK)
    # 위험 구간 글리치 조각(결정론 의사난수 대신 고정 좌표)
    glitch = [(0, 2, 4, OR2), (5, 5, 3, MAG3), (2, 1, 3, OR3), (6, 6, 4, OR2), (3, 3, 3, MAG2), (4, 0, 2, OR3), (7, 4, 3, OR2)]
    for n, k in enumerate(range(safe, 12)):
        gx, gy, gl, gc = glitch[n % len(glitch)]
        im.hline(CELL_X + gx, cell_y(k) + gy, gl, gc)
    # 안전선: 칸 safe-1 과 safe 사이 gap 행 (안전 칸 = 0..safe-1)
    ly = cell_y(safe - 1) - 1
    im.hline(FX0 + 1, ly, FW - 2, CY3)
    # 선 바로 위쪽(위험 시작) 한 칸 높이 위에 얇은 magenta 경계
    # 좌측 포인터 ▶ (cyan_3, 외곽 ink)
    ptr = ["6666.", "6dd66", "6ddd66", "6dd66", "6666."]
    ptr = [
        "66666..",
        "6ddd66.",
        "6dddd66",
        "6ddd66.",
        "66666..",
    ]
    ptr = [
        "6666.",
        "6dd66",
        "6dddd",
        "6dd66",
        "6666.",
    ]
    # 위 임시 맵 대신 명확한 5×5 화살표
    arrow = Idx.from_rows([
        "6....",
        "666..",
        "6dd66",
        "666..",
        "6....",
    ], remap={"d": CY3})
    arrow = Idx.from_rows([
        "66...",
        "6d66.",
        "6ddd6",
        "6d66.",
        "66...",
    ], remap={"d": CY3})
    im.blit(arrow, 0, ly - 2)
    # 눈금: 오른쪽 바깥, 칸마다 2px, 4칸마다 4px
    for k in range(12):
        cy = cell_y(k) + 3
        n = 3 if (k + 1) % 4 == 0 else 2
        im.hline(FX0 + FW, cy, n, MAU1 if k >= safe else MAU2)
    # 최상단 위험 표시: 프레임 윗변에 orange_3 틈(글리치 노치)
    im.hline(FX0 + 3, FY0, 4, OR3)
    im.hline(FX0 + 9, FY0, 2, MAG3)
    return im


def trip_gauge_composite(safe, value, stage):
    im = trip_bg(safe)
    cells = trip_cells()
    for k in range(min(value, 12)):
        danger = k >= safe
        f = (4 if danger else 0) + stage
        im.blit(nine_patch_free(cells, f * CELL_W, CELL_W), CELL_X, cell_y(k))
    return im


def nine_patch_free(sheet, x, w):
    o = Idx(w, sheet.h)
    o.a = sheet.a[:, x:x + w].copy()
    return o


def make_trip():
    emit(trip_bg(4), "ui_trip_gauge_bg_s4", frames=1, desc="트립 게이지 바탕(세로 12칸, 안전선 4: 시안 선+포인터, 위쪽은 위험 구간 해저드·글리치)",
         cells=12, safe=4, cell=[CELL_X, CELL_TOP0, CELL_W, CELL_H], pitch=PITCH, bottom_up=True, safe_line_y=cell_y(3) - 1)
    emit(trip_bg(5), "ui_trip_gauge_bg_s5", frames=1, desc="트립 게이지 바탕(안전선 5 종족용)",
         cells=12, safe=5, cell=[CELL_X, CELL_TOP0, CELL_W, CELL_H], pitch=PITCH, bottom_up=True, safe_line_y=cell_y(4) - 1)
    emit(trip_cells(), "ui_trip_cells", frames=8, cell=[CELL_W, CELL_H],
         order=["safe_s0", "safe_s1", "safe_s2", "safe_s3", "danger_s0", "danger_s1", "danger_s2", "danger_s3"],
         stage_rule={"s0": "trip<=safe", "s1": "trip=safe+1..safe+3", "s2": "trip=safe+4..9", "s3": "trip>=10"},
         desc="트립 칸 채움 8종(안전 4단계 + 위험 4단계). 엔진이 칸 k(0=아래) 위치 CELL_X, cell_y(k) 에 그린다")
    for s, val in enumerate((3, 6, 9, 12)):
        emit(trip_gauge_composite(4, val, s), "ui_trip_gauge_stage%d" % s, frames=1,
             desc="트립 게이지 단계 %d 예시(안전선 4, 값 %d). 실제 UI 는 bg + ui_trip_cells 조합" % (s, val), example_value=val)


# ───────────────────────── 슬롯 ─────────────────────────
def slot_square(size, ring, fill, lit=None, dashed=False, ins=(2, 1)):
    m = rounded_mask(size, size, ins)
    im = Idx(size, size)
    r = m & ~erode(m)
    im.fill_mask(erode(m), fill)
    if dashed:
        ys, xs = np.nonzero(r)
        for y, x in zip(ys, xs):
            if ((x + y) // 2) % 2 == 0:
                im.a[y, x] = ring
            else:
                im.a[y, x] = fill
    else:
        im.fill_mask(r, ring)
    if lit is not None:
        inn = erode(m)
        top = inn & shift(~inn, 0, 1)
        im.fill_mask(top, lit)
    return im


def make_slots():
    # 유물 슬롯 26×26 ×3 (normal / hover / empty)
    n = ring_frame([INK, DEEP], MIDNIGHT, lit=VOID, size=26, ins=(2, 1))
    h = ring_frame([YE3, DEEP], MIDNIGHT, lit=VOID, size=26, ins=(2, 1))
    e = slot_square(26, DEEP, MIDNIGHT, dashed=True)
    emit(hstack([n, h, e]), "ui_slot_relic", frames=3, states=["normal", "hover", "empty"], icon_offset=[1, 1],
         desc="유물 슬롯 26×26(HUD 26px 간격, 24×24 아이콘을 (1,1) 에)")
    # 소모품 슬롯 28×28 ×3
    n = ring_frame([INK, OR1, DEEP], INDIGO, lit=MIDNIGHT, size=28, ins=(3, 1, 1))
    h = ring_frame([INK, YE3, OR1], INDIGO, lit=MIDNIGHT, size=28, ins=(3, 1, 1))
    e = slot_square(28, OR1, MIDNIGHT, dashed=True, ins=(3, 1, 1))
    emit(hstack([n, h, e]), "ui_slot_consum", frames=3, states=["normal", "hover", "empty"], icon_offset=[2, 2],
         desc="소모품 슬롯 28×28(오렌지 테두리로 유물 슬롯과 구분, 24×24 아이콘을 (2,2) 에)")
    # 노드 슬롯: 링 오버레이 24×24 ×4 (available / current / visited / locked), 가운데 투명
    emit(hstack([node_ring(s) for s in ("available", "current", "visited", "locked")]), "ui_slot_node", frames=4,
         states=["available", "current", "visited", "locked"],
         desc="노드 링 오버레이 24×24(16×16 노드 아이콘을 (4,4) 에). current 는 yellow_3 이중 링")
    # 손패 빈 칸(코인 32×32 점선)
    emit(coin_slot(), "ui_coin_slot", desc="손패 빈 칸(코인 32×32 점선 둥근 사각)")
    # 일반 빈 칸 40×40 (주머니 그리드)
    emit(slot_square(40, MAU1, MIDNIGHT, dashed=True, ins=(4, 2, 1, 1)), "ui_slot_empty", desc="빈 칸 40×40(주머니 그리드·보상 자리)")


def circle_mask(size, r_out, r_in=None, cx=None, cy=None):
    cx = (size - 1) / 2 if cx is None else cx
    cy = (size - 1) / 2 if cy is None else cy
    ys, xs = np.mgrid[0:size, 0:size]
    d = np.hypot(xs - cx, ys - cy)
    m = d <= r_out
    if r_in is not None:
        m &= d > r_in
    return m


def node_ring(state):
    im = Idx(24, 24)
    outer = circle_mask(24, 11.6)
    ring1 = outer & ~circle_mask(24, 10.6)
    ring2 = circle_mask(24, 10.6) & ~circle_mask(24, 9.6)
    if state == "available":
        im.fill_mask(outer & ~circle_mask(24, 11.0), INK)
        im.fill_mask(ring2 | (circle_mask(24, 11.0) & ~circle_mask(24, 10.0)), CY3)
        im.fill_mask(circle_mask(24, 10.0) & ~circle_mask(24, 9.0), CY1)
    elif state == "current":
        im.fill_mask(outer & ~circle_mask(24, 11.4), INK)
        im.fill_mask(circle_mask(24, 11.4) & ~circle_mask(24, 10.4), YE3)
        im.fill_mask(circle_mask(24, 10.4) & ~circle_mask(24, 9.4), INK)
        im.fill_mask(circle_mask(24, 9.4) & ~circle_mask(24, 8.4), YE3)
        # 네 방향 반짝이 점
        for (x, y) in ((11, 0), (12, 0), (11, 23), (12, 23), (0, 11), (0, 12), (23, 11), (23, 12)):
            im.set(x, y, YE4)
    elif state == "visited":
        im.fill_mask(outer & ~circle_mask(24, 11.0), INK)
        im.fill_mask(circle_mask(24, 11.0) & ~circle_mask(24, 10.0), MAU1)
        # 우하단 체크 배지
        chk = Idx.from_rows([
            ".666666.",
            "66ddddd6",
            "6dddddd6",
            "6ddd6dd6",
            "6d6ddd66",
            "66ddd666",
            ".666666.",
        ], remap={"d": LI3})
        chk = Idx.from_rows([
            ".66666.",
            "6dddddd",
            "6d66dd6",
            "6d6dd66",
            "6dd6666",
            ".66666.",
        ], remap={"d": LI3})
        chk = Idx.from_rows([
            "..6666..",
            ".66dd66.",
            "66dd6dd6",
            "6dd66dd6",
            "66dddd66",
            ".66dd66.",
            "..6666..",
        ], remap={"d": LI3})
        chk = Idx.from_rows([
            ".66666.",
            "66ddd66",
            "6ddd6d6",
            "6d6d6d6",
            "66d6dd6",
            "66ddd66",
            ".66666.",
        ], remap={"d": LI3})
        chk = Idx.from_rows([
            ".66666.",
            "66ddd66",
            "6dddd66",
            "6d6dd66",
            "66d6d66",
            "66ddd66",
            ".66666.",
        ], remap={"d": LI3})
        # 명확한 ✓ (7×7)
        chk = Idx.from_rows([
            ".66666.",
            "6ddddd6",
            "6ddd6d6",
            "6d6d6d6",
            "6dd6dd6",
            "6ddddd6",
            ".66666.",
        ], remap={"d": LI3})
        im.blit(chk, 16, 16)
    else:  # locked
        im.fill_mask(outer & ~circle_mask(24, 11.0), INK)
        im.fill_mask(circle_mask(24, 11.0) & ~circle_mask(24, 10.0), DEEP)
    return im


def coin_slot():
    return slot_square(32, VI2, MIDNIGHT, dashed=True, ins=(4, 2, 1, 1))


# ───────────────────────── 커서(16×16 ×3) ─────────────────────────
def make_cursors():
    arrow = Idx.from_rows([
        "6...............",
        "66..............",
        "6f6.............",
        "6ff6............",
        "6fff6...........",
        "6ffff6..........",
        "6fffff6.........",
        "6ffffff6........",
        "6fffffff6.......",
        "6ffffffff6......",
        "6fffff66666.....",
        "6ff6ff6.........",
        "6f6.6ff6........",
        "66..6ff6........",
        "6....66.........",
        "................",
    ], remap={"f": WHITE})
    # 오른쪽 가장자리에 그림자 단(violet_4)
    for y in range(16):
        row = arrow.a[y]
        xs = np.nonzero(row == WHITE)[0]
        if len(xs):
            arrow.a[y, xs.max()] = VI4
    hand = Idx.from_rows([
        "................",
        ".....666666.....",
        "....6hhhhhh6....",
        "....6hyyyyh6....",
        "....6hyyyyh6....",
        "....66hhhh66....",
        "..66.6666.66....",
        ".6dd6.66.6dd6...",
        ".6dd66dd66dd6...",
        ".6dddddddddd6...",
        "..6dddddddd6....",
        "..6dddddddd6....",
        "...6dddddd6.....",
        "....66dd66......",
        ".....6666.......",
        "................",
    ], remap={"h": YE3, "y": YE4, "d": LI3})
    hand = _hand()
    forb = Idx(16, 16)
    outer = circle_mask(16, 7.6)
    forb.fill_mask(outer, INK)
    forb.fill_mask(circle_mask(16, 6.6) & ~circle_mask(16, 4.4), OR3)
    ys, xs = np.mgrid[0:16, 0:16]
    slash = (np.abs((xs - 7.5) + (ys - 7.5)) <= 1.2) & (np.abs((xs - 7.5) - (ys - 7.5)) < 100)
    # 좌상→우하 대각 슬래시(\): x == y
    slash = (np.abs((xs - 7.5) - (ys - 7.5)) <= 1.3) & circle_mask(16, 6.6)
    forb.fill_mask(circle_mask(16, 7.6) & (np.abs((xs - 7.5) - (ys - 7.5)) <= 2.3) & circle_mask(16, 7.6), INK)
    forb.fill_mask(slash, OR3)
    forb.fill_mask(circle_mask(16, 6.6) & ~circle_mask(16, 4.4) & ~slash, OR3)
    forb.fill_mask(slash & circle_mask(16, 6.6), OR3)
    # 링 안쪽은 어둡게 채워 가독성
    inner = circle_mask(16, 4.4) & ~slash & ~(np.abs((xs - 7.5) - (ys - 7.5)) <= 2.3)
    forb.fill_mask(inner, MIDNIGHT)
    forb.fill_mask(circle_mask(16, 4.4) & ~slash & (np.abs((xs - 7.5) - (ys - 7.5)) <= 2.3), INK)
    # 하이라이트: 링 좌상 호
    for (x, y) in ((3, 4), (4, 3), (5, 2)):
        forb.set(x, y, OR4)
    emit(hstack([arrow, hand, forb]), "ui_cursor", frames=3, states=["default", "throw", "forbidden"],
         hotspots=[[1, 1], [8, 8], [8, 8]], desc="커서 3종(기본·던지는 손·금지)")


def capsule(w, h, x0, y0, x1, y1, r):
    ys, xs = np.mgrid[0:h, 0:w]
    dx, dy = x1 - x0, y1 - y0
    t = np.clip(((xs - x0) * dx + (ys - y0) * dy) / float(dx * dx + dy * dy or 1), 0, 1)
    return np.hypot(xs - (x0 + t * dx), ys - (y0 + t * dy)) <= r


def _hand():
    """던지는 손: 코인을 집게 손가락으로 집은 외계인 손(lime). 핫스팟 (8,8)."""
    return Idx.from_rows([
        "....c..cc..c....",
        ".....666666.....",
        "....6zzyyyy6....",
        "....6zyyyyY6....",
        "....6yyyyYY6....",
        "....6yyYYYY6....",
        ".....666666.....",
        "..66d66..66d66..",
        ".6dd6....6dd6...",
        ".6ddd666666ddd6.".replace("666666", "66..66")[:16],
        ".6dddddddddddD6.",
        ".6dddddddddddD6.",
        "..6dddddddddDD6.",
        "...6DddddddDD6..",
        "....66DDDDDD66..",
        "................",
    ], remap={"d": LI3, "D": LI2, "y": YE3, "z": YE4, "Y": YE2, "c": CY3})


# ───────────────────────── 컨트롤(체크박스·탭·스크롤바·토스트·말풍선·배지) ─────────────────────────
def checkbox(state):
    m = rounded_mask(12, 12, (1,))
    im = Idx(12, 12)
    ring = {"off": VI2, "on": VI3, "hover": YE3, "disabled": MAU1}[state]
    fill = {"off": MIDNIGHT, "on": INDIGO, "hover": MIDNIGHT, "disabled": MIDNIGHT}[state]
    im.fill_mask(m & ~erode(m), INK)
    im.fill_mask(erode(m) & ~erode(erode(m)), ring)
    im.fill_mask(erode(erode(m)), fill)
    if state == "on":
        chk = Idx.from_rows([
            "......6.",
            ".....6d6",
            "6...6d6.",
            "6d.6d6..",
            ".6d6d6..",
            "..6d6...",
            "...6....",
        ], remap={"d": LI3})
        chk = Idx.from_rows([
            "......d",
            ".....dd",
            "d...dd.",
            "dd.dd..",
            ".ddd...",
            "..d....",
        ], remap={"d": LI3})
        im.blit(chk, 3, 3)
    return im


def tab(state):
    """24×16, 9-slice(slice 5). 윗면 둥근 모서리, 아랫면은 패널에 이어지도록 열림."""
    w, h = 24, 16
    m = np.ones((h, w), bool)
    for i, n in enumerate((3, 1, 1)):
        m[i, :n] = False
        m[i, w - n:] = False
    im = Idx(w, h)
    body = {"inactive": DEEP, "active": MIDNIGHT, "hover": ULTRA}[state]
    edge = {"inactive": ULTRA, "active": VI3, "hover": VI2}[state]
    outline = m & ~erode(m)
    outline[h - 1, :] = False
    im.fill_mask(m, body)
    im.fill_mask(outline, INK)
    inner = erode(m)
    ring2 = inner & ~erode(inner)
    ring2[h - 2:, :] = False
    ys = np.arange(h)[:, None] * np.ones((1, w), int)
    im.fill_mask(inner & (ys == 1), edge)
    ring2_left = inner & (np.arange(w)[None, :] * np.ones((h, 1), int) == 1)
    im.fill_mask(ring2_left & (ys >= 2) & (ys < h), edge if state != "inactive" else DEEP)
    ring2_right = inner & (np.arange(w)[None, :] * np.ones((h, 1), int) == w - 2)
    im.fill_mask(ring2_right & (ys >= 2) & (ys < h), edge if state != "inactive" else DEEP)
    if state == "active":
        im.hline(1, h - 1, w - 2, MIDNIGHT)  # 패널과 이어짐
        im.vline(0, h - 2, 1, INK)
    elif state == "inactive":
        im.hline(0, h - 1, w, INK)
    else:
        im.hline(0, h - 1, w, INK)
    return im


def scroll_track():
    m = rounded_mask(8, 24, (2, 1))
    im = Idx(8, 24)
    im.fill_mask(m & ~erode(m), INK)
    im.fill_mask(erode(m), MIDNIGHT)
    return im


def scroll_thumb(hover):
    m = rounded_mask(8, 24, (2, 1))
    im = Idx(8, 24)
    im.fill_mask(m & ~erode(m), INK)
    inn = erode(m)
    im.fill_mask(inn, VI2 if not hover else VI3)
    xs = np.arange(8)[None, :] * np.ones((24, 1), int)
    im.fill_mask(inn & (xs == 1), VI3 if not hover else VI4)
    im.fill_mask(inn & (xs == 6), ULTRA if not hover else VI2)
    return im


def slider_knob(hover):
    # 10×14, 코인 모양 손잡이(앞면 ☀ 느낌 점)
    m = rounded_mask(10, 14, (3, 1, 1))
    im = Idx(10, 14)
    im.fill_mask(m & ~erode(m), INK)
    inn = erode(m)
    im.fill_mask(inn, YE3 if not hover else YE4)
    ys = np.arange(14)[:, None] * np.ones((1, 10), int)
    xs = np.arange(10)[None, :] * np.ones((14, 1), int)
    im.fill_mask(inn & ((ys >= 11) | (xs >= 7)), YE2)
    im.fill_mask(inn & (ys == 1) & (xs <= 5), YE4 if not hover else WHITE)
    for y in (5, 7):
        im.hline(3, y + 0, 4, OR1)
    return im


def toast(kind):
    ring = {"info": (CY3, CY1), "good": (LI3, LI1), "warn": (OR3, OR1)}[kind]
    return ring_frame([INK, ring[0], ring[1]], MIDNIGHT, lit=INDIGO, hi=None, ins=(5, 3, 2, 1, 1))


def bubble():
    return ring_frame([INK, WHITE, MAU2], MIDNIGHT, lit=INDIGO, hi=None, ins=(4, 2, 1, 1))


def bubble_tail(right):
    # 10×8: 위 두 행은 말풍선 테두리와 이어지는 부분
    rows = [
        "wwwwwwwww.",
        "mMMMMMMMm.",
        ".6mMMMMm6.",
        "..6mMMm6..",
        "...6mm6...",
        "....66....",
        "....6.....",
        "..........",
    ]
    rows = [
        "6wwwwwwww6",
        "6mmmmmmmm6",
        ".6MMMMMM6.",
        "..6MMMM6..",
        "...6MM6...",
        "....66....",
    ]
    rows = [
        "6wwwwwww6.",
        "6MMMMMMM6.",
        ".6MMMMM6..",
        "..6MMM6...",
        "...6M6....",
        "....6.....",
    ]
    im = Idx.from_rows([r + "." * (10 - len(r)) if len(r) < 10 else r for r in rows], remap={"w": WHITE, "M": MIDNIGHT, "m": MAU2})
    if right:
        im.a = im.a[:, ::-1].copy()
    return im


def badge_round(main, hi, shade):
    m = circle_mask(12, 5.6)
    im = Idx(12, 12)
    im.fill_mask(circle_mask(12, 5.9), INK)
    im.fill_mask(circle_mask(12, 4.9), main)
    ys, xs = np.mgrid[0:12, 0:12]
    im.fill_mask(circle_mask(12, 4.9) & ((ys + xs) >= 16), shade)
    for (x, y) in ((3, 3), (4, 3), (3, 4)):
        im.set(x, y, hi)
    return im


def badge_pill(kind):
    ring = {"normal": (YE3, OR1), "alert": (OR3, OR1)}[kind]
    return ring_frame([INK, ring[0], ring[1]], MIDNIGHT, hi=None, size=16, ins=(3, 1, 1))


def badge_new():
    font = {
        "N": ["x..x", "xx.x", "xxxx", "x.xx", "x..x"],
        "E": ["xxx", "x..", "xx.", "x..", "xxx"],
        "W": ["x...x", "x...x", "x.x.x", "xx.xx", "x...x"],
    }
    im = Idx(19, 9)
    m = rounded_mask(19, 9, (2, 1))
    im.fill_mask(m & ~erode(m), INK)
    im.fill_mask(erode(m), MAG2)
    im.fill_mask(erode(m) & (np.arange(9)[:, None] * np.ones((1, 19), int) == 1), MAG3)
    x = 2
    for ch in "NEW":
        g = font[ch]
        for yy, row in enumerate(g):
            for xx, c in enumerate(row):
                if c == "x":
                    im.set(x + xx, 2 + yy, WHITE)
        x += len(g[0]) + 1
    return im


def make_controls():
    emit(hstack([checkbox(s) for s in ("off", "on", "hover", "disabled")]), "ui_checkbox", frames=4,
         states=["off", "on", "hover", "disabled"], desc="체크박스 12×12 ×4")
    emit(hstack([tab(s) for s in ("inactive", "active", "hover")]), "ui_tab", frames=3, slice=5,
         states=["inactive", "active", "hover"], desc="탭 24×16 ×3(9-slice 5), 활성 탭은 패널 바탕과 이어짐")
    emit(scroll_track(), "ui_scroll_track", slice=3, desc="스크롤바 트랙 8×24(세로 9-slice 3)")
    emit(hstack([scroll_thumb(False), scroll_thumb(True)]), "ui_scroll_thumb", frames=2, slice=3,
         states=["normal", "hover"], desc="스크롤바 손잡이 8×24 ×2(세로 9-slice 3)")
    emit(hstack([slider_knob(False), slider_knob(True)]), "ui_slider_knob", frames=2, states=["normal", "hover"],
         desc="슬라이더 손잡이 10×14 ×2(코인 모양)", hotspot=[5, 7])
    emit(hstack([toast(k) for k in ("info", "good", "warn")]), "ui_toast", frames=3, slice=8,
         states=["info", "good", "warn"], desc="토스트 9-slice 24×24 ×3(cyan·lime·orange)")
    emit(bubble(), "ui_bubble", slice=8, desc="말풍선 몸통 9-slice(흰 테두리로 패널과 구분)")
    emit(hstack([bubble_tail(False), bubble_tail(True)]), "ui_bubble_tail", frames=2, states=["left", "right"],
         desc="말풍선 꼬리 10×8 ×2(왼쪽/오른쪽), 몸통 아랫변에 겹쳐 그린다")
    emit(hstack([badge_round(YE3, YE4, YE2), badge_round(MAG3, MAG4, MAG2), badge_round(CY3, CY4, CY1)]), "ui_badge_round",
         frames=3, states=["yellow", "magenta", "cyan"], desc="원형 배지 12×12 ×3(개수·알림 점)")
    emit(hstack([badge_pill("normal"), badge_pill("alert")]), "ui_badge_pill", frames=2, slice=5,
         states=["normal", "alert"], desc="알약 배지 9-slice 16×16 ×2('한 번 더?' 배지 바탕, 알림은 orange)")
    emit(badge_new(), "ui_badge_new", desc="NEW 배지 19×9(미발견·신규 해금)")


# ───────────────────────── 포스터 프레임(액자) ─────────────────────────
def poster():
    m = rounded_mask(24, 24, (2, 1))
    im = Idx(24, 24)
    cur = m
    for c in (INK, YE2, YE3, YE2, INK):
        e = erode(cur)
        im.fill_mask(cur & ~e, c)
        cur = e
    # 두 번째 안쪽 그림자 링(일러스트 위에 드리운 그림자)
    e = erode(cur)
    im.fill_mask(cur & ~e, INK)
    # 코너 보석(시안) 3×3 — 코너 영역 안쪽
    for (cx, cy) in ((3, 3), (20, 3), (3, 20), (20, 20)):
        im.set(cx, cy, CY3)
        im.set(cx - 1 if cx < 12 else cx + 1, cy, CY1)
        im.set(cx, cy - 1 if cy < 12 else cy + 1, CY1)
        im.set(cx + (1 if cx < 12 else -1), cy + (1 if cy < 12 else -1), CY1)
    # 코너의 금색 하이라이트
    im.set(1, 4, YE4)
    im.set(4, 1, YE4)
    # 가운데는 완전 투명(일러스트가 비침) — cur 이후 영역은 이미 투명
    return im


# ───────────────────────── 코인 주머니 아이콘 ─────────────────────────
def pouch():
    im = Idx(24, 24)
    ys, xs = np.mgrid[0:24, 0:24]
    # 위로 쌓인 코인 3장
    coins = np.zeros((24, 24), bool)
    for (cx, cy) in ((8.5, 5.5), (15, 5.5), (11.8, 3.6)):
        coins |= circle_mask(24, 2.9, cx=cx, cy=cy)
    belly = ((xs - 11.5) / 8.6) ** 2 + ((ys - 16.5) / 6.6) ** 2 <= 1
    neck = (ys >= 8) & (ys <= 12) & (np.abs(xs - 11.5) <= 3.4 + (ys - 8) * 0.6)
    ruffle = (ys >= 6) & (ys <= 8) & (np.abs(xs - 11.5) <= 6.4)
    ruffle &= ~((ys == 6) & (xs % 3 == 0))
    shape = belly | neck | ruffle
    both = shape | coins
    im.fill_mask(dilate(both) & ~both, INK)
    im.fill_mask(coins, YE3)
    im.fill_mask(coins & (xs + ys >= 16), YE2)
    im.fill_mask(coins & (xs + ys <= 11), YE4)
    im.fill_mask(shape, VI3)
    d = (xs - 11.5) * 0.8 + (ys - 16.5) * 0.7
    im.fill_mask(shape & (d > 3.0), VI2)
    im.fill_mask(shape & (d > 6.2), ULTRA)
    im.fill_mask(shape & (d < -4.6) & (ys > 11), VI4)
    im.fill_mask(ruffle & (ys <= 7), VI4)
    im.fill_mask(ruffle & (ys == 8), VI2)
    # 끈 + 매듭 + 늘어진 끈 끝
    rope = (ys >= 11) & (ys <= 12) & (np.abs(xs - 11.5) <= 5.2) & shape
    im.fill_mask(rope & (ys == 11), YE3)
    im.fill_mask(rope & (ys == 12), YE2)
    im.rect(10, 11, 3, 3, YE3)
    im.rect(10, 13, 3, 1, YE2)
    im.rect(8, 13, 2, 3, YE3)
    im.rect(14, 13, 2, 3, YE3)
    im.set(8, 15, YE2)
    im.set(15, 15, YE2)
    # 주머니 배 위의 별 무늬(코인 주머니 느낌)
    for (x, y) in ((11, 17), (10, 18), (12, 18), (11, 19), (11, 18)):
        im.set(x, y, YE3)
    im.set(11, 18, YE4)
    return im


def make_pouch():
    emit(pouch(), "ui_icon_pouch", desc="코인 주머니 아이콘 24×24(HUD 주머니 버튼)")


# ───────────────────────── 모닥불: 녹아내리는 네온 촛불 3프레임 ─────────────────────────
def candle(f):
    W, H = 32, 48
    im = Idx(W, H)
    ys, xs = np.mgrid[0:H, 0:W]
    # 초 몸통 x 10..21, y 18..40
    body_l, body_r = 10, 21
    top_y, bot_y = 20, 42
    # 위쪽으로 살짝 녹아 내려앉은 윗면(비대칭)
    im.rect(body_l, top_y, body_r - body_l + 1, bot_y - top_y + 1, MAG2)
    # 윗면 타원(녹은 왁스 웅덩이)
    for x in range(body_l, body_r + 1):
        im.set(x, top_y - 1, MAG3)
    im.hline(body_l + 1, top_y - 2, body_r - body_l - 1, MAG3)
    # 명암: 오른쪽 그림자, 왼쪽 하이라이트
    im.rect(body_r - 3, top_y, 4, bot_y - top_y + 1, MAG1)
    im.rect(body_r - 4, top_y, 1, bot_y - top_y + 1, MAG2)
    im.rect(body_l + 1, top_y, 2, bot_y - top_y - 2, MAG3)
    im.rect(body_l + 1, top_y + 2, 1, 8, MAG4)
    # 흘러내리는 왁스 가닥(프레임마다 길이가 늘어남)
    drips = [(11, 5 + f * 2, 3), (15, 9 + f * 2 + (1 if f == 2 else 0), 2), (19, 3 + f * 3, 2), (13, 2 + f, 2)]
    for (dx, dl, dw) in drips[:3]:
        im.rect(dx, top_y + 3, dw, dl, MAG3 if dx < 15 else MAG2)
        im.rect(dx + dw - 1, top_y + 3, 1, dl, MAG2 if dx < 15 else MAG1)
        # 가닥 끝 물방울
        im.set(dx, top_y + 3 + dl, MAG3)
        im.set(dx + 1, top_y + 3 + dl, MAG2)
    # 바닥 웅덩이(프레임마다 넓어짐): 시안 네온 접시
    px0, px1 = 6 - f, 25 + f
    im.rect(px0, bot_y + 1, px1 - px0 + 1, 2, MAG2)
    im.rect(px0 + 1, bot_y + 3, px1 - px0 - 1, 1, MAG1)
    im.hline(px0 + 2, bot_y + 1, 5, MAG3)
    # 심지
    im.rect(15, top_y - 7, 2, 6, INK)
    # 불꽃(3프레임: 왼/가운데/오른쪽으로 일렁)
    sway = (-1, 0, 1)[f]
    tall = (9, 10, 9)[f]
    fx = 16 + sway
    for i in range(tall):
        y = top_y - 7 - i
        t = i / tall
        halfw = max(0, int(round(3.2 * (1 - abs(t - 0.28) / 0.72) ** 0.9))) if t > 0 else 2
        tipshift = int(round(sway * t * 2))
        x0 = fx - halfw + tipshift
        im.hline(x0, y, halfw * 2, OR3)
    # 불꽃 안쪽 노랑 / 코어 흰빛
    for i in range(tall - 3):
        y = top_y - 7 - i
        t = i / tall
        halfw = max(0, int(round(2.2 * (1 - abs(t - 0.25) / 0.75) ** 0.9)))
        tipshift = int(round(sway * t * 2))
        if halfw:
            im.hline(fx - halfw + tipshift, y, halfw * 2, YE3)
    for i in range(1, 5):
        y = top_y - 7 - i
        im.hline(fx - 1 + int(round(sway * i / tall * 2)), y, 2, YE4)
    # 불꽃 끝 magenta 불티
    im.set(fx + sway * 2 + (1 if f == 1 else 0), top_y - 7 - tall - 1, MAG3)
    # 외곽선
    im.outline(INK)
    # 불꽃은 외곽선을 orange_1 로(따뜻하게): 심지 위 영역만
    return im


def make_campfire():
    emit(hstack([candle(i) for i in range(3)]), "ui_campfire", frames=3, fps=6, kind_note="melting neon candle",
         desc="모닥불 = 녹아내리는 네온 촛불 32×48 ×3프레임(6fps 루프)")


def main():
    make_frames()
    make_buttons()
    make_bars()
    make_trip()
    make_slots()
    make_cursors()
    make_controls()
    emit(poster(), "ui_poster_frame", slice=8, desc="이벤트 일러스트 액자 9-slice(가운데 투명, 192px 일러스트 위에 덮음)")
    make_pouch()
    make_campfire()
    return OUT


if __name__ == "__main__":
    out = main()
    sheet_png([i for _, i in out], os.path.join(ROOT, "out", "art", "ui_sheet.png"), scale=4, cols=6, labels=[a for a, _ in out])
    print(len(out), "assets")
