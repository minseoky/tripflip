#!/usr/bin/env python3
"""코인 회전 프레임 프로토타입(ART_BIBLE §5.3 규칙 검증용) → out/art/coin_spin_proto.png
32×32 마스터, 가로축 회전 12프레임(30° 간격), 두께 4px, 가까운 쪽 테두리(에지 띠)가 보인다.
정식 구현은 tools/sprites/coin.py(별도 작업)에서 이 규칙을 따른다."""
import math
import os
import sys

from PIL import Image, ImageDraw

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from make_trip32 import COLORS, rgb  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
C = {n: rgb(h) for h, n, _ in COLORS}
S = 32          # 마스터 크기
R = 15          # 반지름(외곽선 포함 31px 지름, 가운데 정렬)
T = 4           # 두께(px)
RAINBOW = ["magenta_3", "orange_3", "yellow_3", "lime_3", "cyan_3", "violet_3"]


def face_colors(face):
    if face == "heads":
        return dict(o=C["plum"], rim=C["yellow_3"], body=C["orange_3"], dark=C["orange_2"], hi=C["yellow_4"])
    return dict(o=C["ultra_dark"], rim=C["cyan_3"], body=C["cyan_2"], dark=C["cyan_1"], hi=C["cyan_4"])


def emblem(d, face, cx, cy, sy, col):
    """면 아이콘(16×16 기준)을 세로 압축 비율 sy 로 그림. ☀ = 원+8광선, ☾ = 초승달+점 3."""
    def P(x, y):
        return (cx + x, cy + round(y * sy))
    if face == "heads":
        d.ellipse([P(-4, -4), P(4, 4)], fill=col["dark"])
        d.ellipse([P(-3, -3), P(3, 3)], fill=col["hi"])
        for dx, dy in ((0, 1), (1, 0), (0, -1), (-1, 0), (1, 1), (1, -1), (-1, 1), (-1, -1)):
            d.line([P(dx * 6, dy * 6), P(dx * 9, dy * 9)], fill=col["dark"], width=2)
    else:
        d.ellipse([P(-6, -6), P(6, 6)], fill=col["hi"])
        d.ellipse([P(-3, -8), P(8, 3)], fill=col["body"])
        for px, py in ((6, -6), (8, -1), (4, 7)):
            d.point(P(px, py), fill=col["hi"])


def frame(k, edge_rainbow=False, tick=0):
    """k = 0..11, θ = 30k°. 0 = 앞면 정면, 6 = 뒷면 정면, 3·9 = 에지."""
    th = math.radians(30 * k)
    c, s = math.cos(th), math.sin(th)
    im = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    cx = cy = S // 2
    face = "heads" if c >= 0 else "tails"
    col = face_colors(face)
    ry = max(0, round(R * abs(c)))           # 면의 세로 반지름
    band = round(T * abs(s))                  # 보이는 에지 띠 높이
    near_top = s > 0                          # 가까운 쪽 = 윗 테두리(θ∈(0,180))
    # 에지 띠: 면 타원과 같은 폭, 가까운 쪽으로 band 만큼 밀린 타원을 먼저 그려 겹침
    oy = -band if near_top else band
    edge_cols = [C[n] for n in RAINBOW] if edge_rainbow else [C["mauve_1"], C["mauve_2"]]
    if band > 0 and ry > 0:
        for i in range(band + 1):
            dy = oy * i / band
            d.ellipse([cx - R, cy - ry + dy, cx + R, cy + ry + dy], fill=col["o"])
        for i in range(band + 1):
            dy = oy * i / band
            cc = edge_cols[(i + tick) % len(edge_cols)]
            d.ellipse([cx - R + 1, cy - ry + dy + 1, cx + R - 1, cy + ry + dy - 1], fill=cc)
    if ry > 0:
        d.ellipse([cx - R, cy - ry, cx + R, cy + ry], fill=col["o"])
        d.ellipse([cx - R + 1, cy - ry + 1, cx + R - 1, cy + ry - 1], fill=col["rim"])
        inner = max(0, ry - 3)
        if inner > 0:
            d.ellipse([cx - R + 3, cy - inner, cx + R - 3, cy + inner], fill=col["body"])
            d.pieslice([cx - R + 3, cy - inner, cx + R - 3, cy + inner], 200, 340, fill=col["hi"])
            if inner > 2:
                d.ellipse([cx - R + 5, cy - inner + 2, cx + R - 5, cy + inner - 2], fill=col["body"])
            if inner >= 4:
                emblem(d, face, cx, cy, abs(c), col)
    else:   # 완전 에지: 32×(T+2) 띠
        d.rectangle([cx - R, cy - T // 2 - 1, cx + R, cy + T // 2 + 1], fill=col["o"])
        for i in range(T):
            cc = edge_cols[(i + tick) % len(edge_cols)]
            d.line([cx - R + 1, cy - T // 2 + i, cx + R - 1, cy - T // 2 + i], fill=cc)
    return im


def shadow(h_px):
    """공중 높이(px)에 따른 그림자 타원: 바닥 28×6 → 정점(72px) 16×3."""
    t = min(1.0, h_px / 72.0)
    w = round(28 - 12 * t)
    h = round(6 - 3 * t)
    im = Image.new("RGBA", (S, 8), (0, 0, 0, 0))
    ImageDraw.Draw(im).ellipse([(S - w) // 2, (8 - h) // 2, (S + w) // 2, (8 + h) // 2], fill=C["void"] + (255,))
    return im


def main():
    K = 4
    bg = C["indigo"] + (255,)
    rows = [("normal", False), ("edge-rainbow", True)]
    sheet = Image.new("RGBA", (12 * (S * K + 8) + 8, len(rows) * (S * K + 24) + 120), bg)
    d = ImageDraw.Draw(sheet)
    for r, (name, rb) in enumerate(rows):
        d.text((8, r * (S * K + 24) + 2), name, fill=(242, 238, 250))
        for k in range(12):
            f = frame(k, rb, tick=k)
            up = f.resize((S * K, S * K), Image.NEAREST)
            sheet.alpha_composite(up, (8 + k * (S * K + 8), r * (S * K + 24) + 16))
            d.text((8 + k * (S * K + 8), r * (S * K + 24) + 16 + S * K + 2), "f%d" % k, fill=(154, 147, 184))
    # 그림자 샘플: 높이 0/24/48/72
    y0 = len(rows) * (S * K + 24) + 8
    d.text((8, y0), "shadow @ h=0/24/48/72  (x4)", fill=(242, 238, 250))
    for i, h in enumerate((0, 24, 48, 72)):
        sh = shadow(h).resize((S * K, 8 * K), Image.NEAREST)
        sheet.alpha_composite(sh, (8 + i * (S * K + 8), y0 + 16))
    # ×1 실제 크기 미리보기
    d.text((8, y0 + 56), "x1 actual:", fill=(242, 238, 250))
    for k in range(12):
        sheet.alpha_composite(frame(k), (80 + k * 36, y0 + 52))
    for k in range(12):
        sheet.alpha_composite(frame(k, True, k), (80 + k * 36, y0 + 86))
    out = os.path.join(ROOT, "out", "art", "coin_spin_proto.png")
    sheet.convert("RGB").save(out)
    print(out)


if __name__ == "__main__":
    main()
