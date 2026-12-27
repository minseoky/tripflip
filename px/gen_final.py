"""bg_final brief 생성기: 진짜 검은 공허 + 소수의 강한 네온(HOUSE 간판) + 룰렛 바닥 반사 + 벨벳 드레이프 + 별 칩 더미 램프.
타원은 outline 폴리곤으로(kind=ellipse 는 이 환경에서 멈춘다).   python3 px/gen_final.py > px/final/brief.json"""
import json
import math

W, H = 640, 360


def ell(cx, cy, rx, ry, n=24):
    return [[round(cx + rx * math.cos(2 * math.pi * k / n), 4), round(cy + ry * math.sin(2 * math.pi * k / n), 4)] for k in range(n)]


def px_rect(x, y, w, h):
    return [round(x / W, 4), round(y / H, 4), round(w / W, 4), round(h / H, 4)]


def card(cx, cy, w, h, ang):
    a = math.radians(ang)
    return [[round(cx + (dx * math.cos(a) - dy * math.sin(a)) / W, 4), round(cy + (dx * math.sin(a) + dy * math.cos(a)) / H, 4)]
            for dx, dy in ((-w, -h), (w, -h), (w, h), (-w, h))]


shapes = [
    {"id": "void", "plane": "sky", "box": [0, 0, 1, 1], "tone": "#05030f", "form": "flat", "role": "mass"},
    {"id": "hall", "plane": "far", "box": [0, 0, 1, 0.64], "tone": "#0a0618", "form": "relief", "pattern": {"kind": "weave", "cell": 0.12}, "role": "mass"},
    # 벨벳 드레이프(양 가장자리): 주름 = ridged relief
    {"id": "drapeL", "plane": "far", "box": px_rect(0, 0, 70, 232), "tone": "#4a1a5c", "form": {"kind": "relief"}, "pattern": {"kind": "streaks", "cell": 0.05}, "role": "mass"},
    {"id": "drapeR", "plane": "far", "box": px_rect(570, 0, 70, 232), "tone": "#4a1a5c", "form": {"kind": "relief"}, "pattern": {"kind": "streaks", "cell": 0.05}, "role": "mass"},
]

# --- HOUSE 네온 간판: 막대 글자(굵기 3px), 마젠타 글자 + 시안 테두리 ---
T = 4
LW, LH, GAP = 32, 42, 12
x0 = (W - (5 * LW + 4 * GAP)) / 2
y0 = 34
bars = []


def hbar(x, y, w): bars.append((x, y, w, T))
def vbar(x, y, h): bars.append((x, y, T, h))


for i, ch in enumerate("HOUSE"):
    x = x0 + i * (LW + GAP)
    if ch == "H":
        vbar(x, y0, LH); vbar(x + LW - T, y0, LH); hbar(x, y0 + LH // 2 - 1, LW)
    elif ch == "O":
        hbar(x, y0, LW); hbar(x, y0 + LH - T, LW); vbar(x, y0, LH); vbar(x + LW - T, y0, LH)
    elif ch == "U":
        vbar(x, y0, LH); vbar(x + LW - T, y0, LH); hbar(x, y0 + LH - T, LW)
    elif ch == "S":
        hbar(x, y0, LW); hbar(x, y0 + LH // 2 - 1, LW); hbar(x, y0 + LH - T, LW); vbar(x, y0, LH // 2); vbar(x + LW - T, y0 + LH // 2, LH // 2)
    elif ch == "E":
        vbar(x, y0, LH); hbar(x, y0, LW); hbar(x, y0 + LH // 2 - 1, LW - 6); hbar(x, y0 + LH - T, LW)
for k, (x, y, w, h) in enumerate(bars):
    shapes.append({"id": f"neon{k}", "plane": "far", "box": px_rect(x, y, w, h), "tone": "#ff4fd8", "form": {"kind": "round", "of": "cylinderX" if w > h else "cylinder"}, "role": "light", "emis": 125, "cast": "none"})
# 간판 테두리(시안) + 뒤판
fx0, fx1, fy0, fy1 = x0 - 14, x0 + 5 * LW + 4 * GAP + 14, y0 - 12, y0 + LH + 12
shapes.append({"id": "signPanel", "plane": "far", "box": px_rect(fx0 - 4, fy0 - 4, fx1 - fx0 + 8, fy1 - fy0 + 8), "tone": "#120a2a", "form": "flat", "role": "mass", "cast": "none"})
for k, (x, y, w, h) in enumerate([(fx0, fy0, fx1 - fx0, T), (fx0, fy1 - T, fx1 - fx0, T), (fx0, fy0, T, fy1 - fy0), (fx1 - T, fy0, T, fy1 - fy0)]):
    shapes.append({"id": f"frame{k}", "plane": "far", "box": px_rect(x, y, w, h), "tone": "#34f0ff", "form": {"kind": "round", "of": "cylinderX" if w > h else "cylinder"}, "role": "light", "emis": 120, "cast": "none"})

# --- 룰렛 바닥: 벨벳 바닥 + 동심 타원 띠(원근). 겹쳐 그린 타원: 큰 것부터 띠색, 그 위에 약간 작은 바닥색 ---
FL = {"kind": "plane", "pitch": 74, "horizon": 0.62}
shapes.append({"id": "floor", "plane": "far", "box": [0, 0.62, 1, 0.38], "tone": "#1d1446", "form": FL, "pattern": {"kind": "weave", "cell": 0.08}, "role": "mass", "reflect": 0.55, "gloss": 0.6})
for k, (rx, ry, band, inner, emis) in enumerate([(0.52, 0.30, "#ff4fd8", "#2b0f3a", 75), (0.42, 0.235, "#7a1f6e", "#2a1f6b", 0), (0.31, 0.17, "#8a2a1a", "#2b0f3a", 0), (0.2, 0.105, "#0f5a7a", "#2a1f6b", 0)]):
    shapes.append({"id": f"band{k}", "plane": "far", "outline": ell(0.5, 0.97, rx, ry), "tone": band, "form": "flat" if emis else FL, "role": "light" if emis else "mass", **({"emis": emis} if emis else {"reflect": 0.5, "gloss": 0.6}), "cast": "none"})
    shapes.append({"id": f"fill{k}", "plane": "far", "outline": ell(0.5, 0.97, rx - 0.008, ry - 0.014), "tone": inner, "form": FL, "role": "mass", "reflect": 0.55, "gloss": 0.6, "cast": "none"})
# --- 떠 있는 카드(원경 가장자리, 어둡게) ---
for i, (cx, cy, w, h, a, t) in enumerate([(0.17, 0.2, 13, 19, -18, "#5a5478"), (0.84, 0.3, 13, 19, 24, "#5a5478"), (0.08, 0.5, 17, 25, 12, "#3b2d8f"), (0.93, 0.14, 17, 25, -30, "#3b2d8f")]):
    shapes.append({"id": f"card{i}", "plane": "far" if i < 2 else "mid", "outline": card(cx, cy, w, h, a), "tone": t, "form": "flat", "pattern": "marks", "role": "mass", "cast": "none"})
# --- 별 칩 더미(바닥 양 끝) + 작은 램프 ---
shapes += [
    {"id": "chipsL", "plane": "fore", "outline": ell(0.03, 0.985, 0.032, 0.03, 14), "tone": "#e0501e", "form": {"kind": "round", "of": "dome"}, "pattern": "marks", "role": "mass"},
    {"id": "chipsR", "plane": "fore", "outline": ell(0.97, 0.985, 0.032, 0.03, 14), "tone": "#d9a01a", "form": {"kind": "round", "of": "dome"}, "pattern": "marks", "role": "mass"},
    {"id": "lampL", "plane": "fore", "box": px_rect(14, 336, 5, 5), "tone": "#ffe03a", "form": "flat", "role": "light", "emis": 110, "cast": "none"},
    {"id": "lampR", "plane": "fore", "box": px_rect(621, 336, 5, 5), "tone": "#ff8a3a", "form": "flat", "role": "light", "emis": 110, "cast": "none"},
]

brief = {
    "size": [W, H], "scene": [1, 1], "planes": ["mid", "far"], "backdrop": True,
    "shapes": shapes,
    "light": {
        "key": {"azimuth": 90, "elevation": 70, "behind": False, "color": "#5a5478", "intensity": 0.2},
        "fill": {"near": 0.5, "far": 0.5},
        "haze": {"color": "#05030f", "from": 0.15, "to": 0.4},
        "lamps": [
            {"x": 0.5, "y": 0.18, "radius": 0.55, "color": "#ff4fd8"},
            {"x": 0.5, "y": 0.18, "radius": 0.35, "color": "#34f0ff"},
            {"x": 0.5, "y": 0.78, "radius": 0.6, "color": "#ff4fd8"},
            {"x": 0.03, "y": 0.94, "radius": 0.1, "color": "#ffe03a"},
            {"x": 0.97, "y": 0.94, "radius": 0.1, "color": "#ff8a3a"},
        ],
        "mirrors": [{"axis": "y", "line": 0.62, "plane": "far"}],
    },
    "motion": [],
    "regions": [{"name": "sign", "box": [0.33, 0.08, 0.34, 0.2], "shape": "signPanel"}, {"name": "floor", "box": [0, 0.62, 1, 0.38], "shape": "floor"}],
}
print(json.dumps(brief, indent=1))
