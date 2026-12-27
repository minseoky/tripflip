"""bg_act3 brief 생성기: 장미창(12 쐐기 스테인드글라스 + 색수차 + 글리치 어긋남) + 랜싯 + 기둥 + 바닥.
쓰기: python3 px/gen_act3.py > px/act3/brief.json"""
import json
import math

W, H = 640, 360
CX, CY = 0.5, 0.19
R = 0.19 * H / W * 0  # unused
RPX = 60  # 장미창 반지름(px)


def wedge(a0, a1, r0, r1, dx=0, dy=0, n=3):
    pts = []
    for k in range(n + 1):
        a = math.radians(a0 + (a1 - a0) * k / n)
        pts.append((r1 * math.cos(a), r1 * math.sin(a)))
    for k in range(n, -1, -1):
        a = math.radians(a0 + (a1 - a0) * k / n)
        pts.append((r0 * math.cos(a), r0 * math.sin(a)))
    return [[round(CX + (x + dx) / W, 4), round(CY + (y + dy) / H, 4)] for x, y in pts]


def disc(r, dx=0, dy=0, n=28):
    return [[round(CX + (r * math.cos(2 * math.pi * k / n) + dx) / W, 4), round(CY + (r * math.sin(2 * math.pi * k / n) + dy) / H, 4)] for k in range(n)]


def lancet(cx, top, bottom, hw, tones):
    # 뾰족 아치 창을 3 조각으로(위·가운데·아래), 조각 사이 틈 = 납틀
    cy = [top, top + (bottom - top) * 0.38, top + (bottom - top) * 0.7, bottom]
    out = []
    for i, t in enumerate(tones):
        y0, y1 = cy[i] + (0.006 if i else 0), cy[i + 1] - 0.006
        if i == 0:
            pts = [[cx, y0], [cx + hw, y1 - (y1 - y0) * 0.0], [cx - hw, y1]]
            pts = [[cx, y0], [cx + hw * 0.55, y0 + (y1 - y0) * 0.35], [cx + hw, y1], [cx - hw, y1], [cx - hw * 0.55, y0 + (y1 - y0) * 0.35]]
        else:
            pts = [[cx - hw, y0], [cx + hw, y0], [cx + hw, y1], [cx - hw, y1]]
        out.append((pts, t))
    return out


shapes = [
    {"id": "sky", "plane": "sky", "box": [0, 0, 1, 1], "tone": "#1d1446", "form": "flat", "role": "mass"},
    {"id": "wall", "plane": "far", "box": [0, 0, 1, 0.66], "tone": "#2a1f6b", "form": "relief", "pattern": {"kind": "panels", "cell": 0.09}, "role": "mass"},
    # 색수차: 장미창 뒤에 어긋난 시안·주황 원판
    {"id": "aberC", "plane": "far", "outline": disc(RPX + 1, -3, 0), "tone": "#34f0ff", "form": "flat", "role": "light", "emis": 90},
    {"id": "aberO", "plane": "far", "outline": disc(RPX + 1, 3, 0), "tone": "#ff8a3a", "form": "flat", "role": "light", "emis": 90},
    {"id": "roseRing", "plane": "far", "outline": disc(RPX + 3), "tone": "#120a2a", "form": {"kind": "round", "of": "cylinder"}, "role": "mass"},
]
tones = ["#ff4fd8", "#1aa0c8", "#a4f52a", "#c92c9a", "#34f0ff", "#5fbf1e"]
glitch = {2: (7, 0), 3: (-5, 2), 8: (9, -1)}  # 쐐기 번호 → 가로 어긋남
for i in range(12):
    a0, a1 = i * 30 + 2, i * 30 + 28
    dx, dy = glitch.get(i, (0, 0))
    shapes.append({"id": f"gl{i}", "plane": "far", "outline": wedge(a0, a1, 14, RPX, dx, dy), "tone": tones[i % 6], "form": "flat",
                   "pattern": {"kind": "cells", "cell": 0.03}, "role": "light", "emis": 105, "transl": 0.9})
# 눈알: 아몬드 공막 + 홍채 + 동공(눈알 모티프 §6.1)
def almond(w, h, n=10):
    top = [(w * (k / n * 2 - 1), -h * (1 - (k / n * 2 - 1) ** 2)) for k in range(n + 1)]
    bot = [(w * (k / n * 2 - 1), h * (1 - (k / n * 2 - 1) ** 2)) for k in range(n, -1, -1)]
    return [[round(CX + x / W, 4), round(CY + y / H, 4)] for x, y in top + bot[1:-1]]


shapes.append({"id": "hub", "plane": "far", "outline": almond(30, 13), "tone": "#cfb5ff", "form": "flat", "role": "light", "emis": 115})
shapes.append({"id": "iris", "plane": "far", "outline": disc(8, 0, 0, 16), "tone": "#1aa0c8", "form": "flat", "role": "light", "emis": 100})
shapes.append({"id": "pupil", "plane": "far", "outline": disc(3, 0, 0, 10), "tone": "#05030f", "form": "flat", "role": "mass", "cast": "none"})
# 글리치 어긋남 띠: 장미창 가장자리에서 가로로 밀린 색수차 조각
for i, (dy, dx0, w, tone) in enumerate([(-38, 52, 46, "#34f0ff"), (-14, -104, 40, "#ff4fd8"), (20, 58, 54, "#ff8a3a"), (44, -96, 34, "#34f0ff"), (-52, -90, 30, "#a4f52a")]):
    shapes.append({"id": f"slv{i}", "plane": "far", "outline": [[round(CX + dx0 / W, 4), round(CY + dy / H, 4)], [round(CX + (dx0 + w) / W, 4), round(CY + dy / H, 4)], [round(CX + (dx0 + w) / W, 4), round(CY + (dy + 3) / H, 4)], [round(CX + dx0 / W, 4), round(CY + (dy + 3) / H, 4)]], "tone": tone, "form": "flat", "role": "light", "emis": 90, "cast": "none"})
for side, cx in (("L", 0.15), ("R", 0.85)):
    tt = ["#34f0ff", "#ff4fd8", "#1aa0c8"] if side == "L" else ["#a4f52a", "#ff4fd8", "#5fbf1e"]
    for i, (pts, t) in enumerate(lancet(cx, 0.05, 0.3, 0.026, tt)):
        shapes.append({"id": f"lan{side}{i}", "plane": "far", "outline": pts, "tone": t, "form": "flat", "pattern": {"kind": "cells", "cell": 0.03}, "role": "light", "emis": 100, "transl": 0.9})
shapes += [
    {"id": "colMidL", "plane": "mid", "box": [0.27, 0.04, 0.05, 0.64], "tone": "#2b0f3a", "form": {"kind": "round", "of": "cylinder"}, "pattern": "grain", "role": "mass"},
    {"id": "colMidR", "plane": "mid", "box": [0.68, 0.04, 0.05, 0.64], "tone": "#2b0f3a", "form": {"kind": "round", "of": "cylinder"}, "pattern": "grain", "role": "mass"},
    {"id": "floor", "plane": "far", "box": [0, 0.66, 1, 0.34], "tone": "#2a1f6b", "form": {"kind": "plane", "pitch": 72, "horizon": 0.66}, "pattern": {"kind": "tiles", "cell": 0.1}, "role": "mass", "reflect": 0.5, "gloss": 0.5},
    {"id": "colNearL", "plane": "fore", "box": [-0.01, 0, 0.045, 1.0], "tone": "#120a2a", "form": {"kind": "round", "of": "cylinder"}, "pattern": "grain", "role": "mass"},
    {"id": "colNearR", "plane": "fore", "box": [0.965, 0, 0.045, 1.0], "tone": "#120a2a", "form": {"kind": "round", "of": "cylinder"}, "pattern": "grain", "role": "mass"},
]

brief = {
    "size": [W, H], "scene": [1, 1], "planes": ["mid", "far"], "backdrop": True,
    "shapes": shapes,
    "light": {
        "key": {"azimuth": 90, "elevation": 60, "behind": False, "color": "#9a93b8", "intensity": 0.25},
        "fill": {"near": 0.08, "far": 0.1},
        "haze": {"color": "#2b0f3a", "from": 0.15, "to": 0.4},
        "lamps": [
            {"x": CX, "y": CY, "radius": 0.7, "color": "#ff4fd8"},
            {"x": 0.15, "y": 0.2, "radius": 0.16, "color": "#34f0ff"},
            {"x": 0.85, "y": 0.2, "radius": 0.16, "color": "#a4f52a"},
        ],
        "mirrors": [{"axis": "y", "line": 0.66, "plane": "far"}],
    },
    "motion": [],
    "regions": [{"name": "rose", "box": [0.4, 0.03, 0.2, 0.36], "shape": "hub"}, {"name": "floor", "box": [0, 0.66, 1, 0.34], "shape": "floor"}],
}
print(json.dumps(brief, indent=1))
