"""bg_final brief 생성기(타원은 outline 폴리곤으로: kind=ellipse 는 이 환경에서 멈춤)."""
import json
import math


def ell(cx, cy, rx, ry, n=24):
    return [[round(cx + rx * math.cos(2 * math.pi * k / n), 4), round(cy + ry * math.sin(2 * math.pi * k / n), 4)] for k in range(n)]


def rect(x, y, w, h):
    return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]


def card(cx, cy, w, h, ang):
    a = math.radians(ang)
    pts = []
    for dx, dy in ((-w, -h), (w, -h), (w, h), (-w, h)):
        pts.append([round(cx + (dx * math.cos(a) - dy * math.sin(a)) / 640 * 1, 4), round(cy + (dx * math.sin(a) + dy * math.cos(a)) / 360, 4)])
    return pts


shapes = [
    {"id": "void", "plane": "sky", "box": [0, 0, 1, 1], "tone": "#05030f", "form": "flat", "role": "mass"},
    {"id": "hall", "plane": "far", "box": [0, 0, 1, 0.64], "tone": "#120a2a", "form": "relief", "pattern": {"kind": "weave", "cell": 0.1}, "role": "mass"},
    # 네온 간판: 아치 프레임 + 가로 바(마퀴), 전부 방출
    {"id": "signTop", "plane": "far", "box": [0.3, 0.05, 0.4, 0.035], "tone": "#ff4fd8", "form": {"kind": "round", "of": "cylinderX"}, "role": "light", "emis": 120},
    {"id": "signBot", "plane": "far", "box": [0.3, 0.2, 0.4, 0.035], "tone": "#ff4fd8", "form": {"kind": "round", "of": "cylinderX"}, "role": "light", "emis": 120},
    {"id": "signL", "plane": "far", "box": [0.3, 0.05, 0.012, 0.185], "tone": "#ff4fd8", "form": {"kind": "round", "of": "cylinder"}, "role": "light", "emis": 120},
    {"id": "signR", "plane": "far", "box": [0.688, 0.05, 0.012, 0.185], "tone": "#ff4fd8", "form": {"kind": "round", "of": "cylinder"}, "role": "light", "emis": 120},
    {"id": "signH", "plane": "far", "box": [0.36, 0.1, 0.28, 0.07], "tone": "#34f0ff", "form": {"kind": "round", "of": "cylinderX"}, "role": "light", "emis": 110},
    {"id": "signPanel", "plane": "far", "box": [0.312, 0.085, 0.376, 0.1], "tone": "#1d1446", "form": "flat", "role": "mass", "cast": "none"},
    # 룰렛 바닥: 벨벳 바닥 위 동심 타원 림(원근)
    {"id": "floor", "plane": "play", "box": [0, 0.62, 1, 0.38], "tone": "#1d1446", "form": {"kind": "plane", "pitch": 74, "horizon": 0.62}, "pattern": "weave", "role": "mass", "reflect": 0.5, "gloss": 0.6},
    {"id": "ringOuter", "plane": "play", "outline": ell(0.5, 0.82, 0.46, 0.15), "tone": "#7a1f6e", "form": {"kind": "plane", "pitch": 74, "horizon": 0.62}, "role": "mass", "reflect": 0.6, "gloss": 0.7, "cast": "none"},
    {"id": "ringInner", "plane": "play", "outline": ell(0.5, 0.82, 0.41, 0.125), "tone": "#1d1446", "form": {"kind": "plane", "pitch": 74, "horizon": 0.62}, "role": "mass", "reflect": 0.5, "gloss": 0.6, "cast": "none"},
    {"id": "neonRing", "plane": "play", "outline": ell(0.5, 0.82, 0.455, 0.147), "tone": "#ffa6ec", "form": "flat", "role": "light", "emis": 100, "cast": "none"},
    {"id": "neonRingIn", "plane": "play", "outline": ell(0.5, 0.82, 0.418, 0.128), "tone": "#ffa6ec", "form": "flat", "role": "mass", "cast": "none"},
    # 떠 있는 카드(원경, 가장자리)
    {"id": "card1", "plane": "far", "outline": card(0.1, 0.22, 14, 20, -18), "tone": "#9a93b8", "form": "flat", "pattern": "marks", "role": "mass", "cast": "none"},
    {"id": "card2", "plane": "far", "outline": card(0.9, 0.3, 14, 20, 24), "tone": "#9a93b8", "form": "flat", "pattern": "marks", "role": "mass", "cast": "none"},
    {"id": "card3", "plane": "mid", "outline": card(0.06, 0.45, 18, 26, 12), "tone": "#5a5478", "form": "flat", "role": "mass", "cast": "none"},
    {"id": "card4", "plane": "mid", "outline": card(0.95, 0.12, 18, 26, -30), "tone": "#5a5478", "form": "flat", "role": "mass", "cast": "none"},
    # 별 칩 더미(양 가장자리 바닥) + 작은 램프
    {"id": "chipsL", "plane": "fore", "outline": ell(0.035, 0.97, 0.06, 0.05, 16), "tone": "#e0501e", "form": {"kind": "round", "of": "dome"}, "pattern": "marks", "role": "mass"},
    {"id": "chipsR", "plane": "fore", "outline": ell(0.965, 0.97, 0.06, 0.05, 16), "tone": "#ffe03a", "form": {"kind": "round", "of": "dome"}, "pattern": "marks", "role": "mass"},
    {"id": "lampL", "plane": "fore", "box": [0.03, 0.9, 0.012, 0.02], "tone": "#ffe03a", "form": "flat", "role": "light", "emis": 110, "cast": "none"},
    {"id": "lampR", "plane": "fore", "box": [0.958, 0.9, 0.012, 0.02], "tone": "#ff8a3a", "form": "flat", "role": "light", "emis": 110, "cast": "none"},
]

brief = {
    "size": [640, 360], "scene": [1, 1], "planes": ["mid", "far"], "backdrop": True,
    "shapes": shapes,
    "light": {
        "key": {"azimuth": 90, "elevation": 70, "behind": False, "color": "#5a5478", "intensity": 0.35},
        "fill": {"near": 0.18, "far": 0.25},
        "haze": {"color": "#05030f", "from": 0.2, "to": 0.5},
        "lamps": [
            {"x": 0.5, "y": 0.14, "radius": 0.7, "color": "#ff4fd8"},
            {"x": 0.5, "y": 0.135, "radius": 0.4, "color": "#34f0ff"},
            {"x": 0.5, "y": 0.82, "radius": 0.5, "color": "#ff4fd8"},
            {"x": 0.03, "y": 0.91, "radius": 0.25, "color": "#ffe03a"},
            {"x": 0.965, "y": 0.91, "radius": 0.25, "color": "#ff8a3a"},
        ],
        "mirrors": [],
    },
    "motion": [],
    "regions": [{"name": "sign", "box": [0.3, 0.05, 0.4, 0.2], "shape": "signTop"}, {"name": "floor", "box": [0, 0.62, 1, 0.38], "shape": "floor"}],
}
print(json.dumps(brief, indent=1))
