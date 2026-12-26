#!/usr/bin/env python3
"""trip32 팔레트 정의 → palette/trip32.hex, palette/trip32_ramps.json, out/art/palette_trip32.png(스트립+램프+대비 표).
사용: python3 tools/palette/make_trip32.py [--no-write] [--table]
정본은 이 파일의 COLORS/RAMPS 이다. ART_BIBLE §2 표는 `--table` 출력과 일치해야 한다(test 로 대조)."""
import argparse
import colorsys
import json
import os

from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))

# (hex, 이름, 용도) — 인덱스 = 순서
COLORS = [
    # 어두운 배경 계열(미드나잇→인디고→딥퍼플) 7단
    ("05030f", "void", "최암부·텍스트 그림자·순흑 대용"),
    ("120a2a", "midnight", "배경 최원경·UI 패널 바탕"),
    ("1d1446", "indigo", "배경 기본·카드/코인 프레임 바탕"),
    ("2a1f6b", "deep_purple", "배경 중경·UI 테두리 어두운색"),
    ("3b2d8f", "ultra_dark", "자외선 램프 1·차가운 계열 외곽선"),
    ("4a1a5c", "plum", "따뜻한 계열 외곽선·마젠타 최암"),
    ("2b0f3a", "ink_purple", "캐릭터 공통 외곽선(짙은 보라)·순흑 대용"),
    # 핫마젠타 4단
    ("7a1f6e", "magenta_1", "마젠타 그림자"),
    ("c92c9a", "magenta_2", "마젠타 기본"),
    ("ff4fd8", "magenta_3", "핫마젠타 네온"),
    ("ffa6ec", "magenta_4", "마젠타 하이라이트"),
    # 일렉트릭 시안 4단
    ("0f5a7a", "cyan_1", "시안 그림자"),
    ("1aa0c8", "cyan_2", "시안 기본"),
    ("34f0ff", "cyan_3", "일렉트릭 시안 네온"),
    ("9af6ff", "cyan_4", "시안 하이라이트·거품"),
    # 애시드 라임 4단
    ("2a6a1f", "lime_1", "라임 그림자·점액 어두움"),
    ("5fbf1e", "lime_2", "라임 기본·점액"),
    ("a4f52a", "lime_3", "애시드 라임 네온"),
    ("d9ff85", "lime_4", "라임 하이라이트"),
    # 울트라바이올렛 3단(최암은 ultra_dark 공유)
    ("7a4fe0", "violet_2", "보라 기본"),
    ("a673ff", "violet_3", "울트라바이올렛 네온"),
    ("cfb5ff", "violet_4", "보라 하이라이트"),
    # 선셋 오렌지 4단
    ("8a2a1a", "orange_1", "오렌지 그림자·빨강 대용"),
    ("e0501e", "orange_2", "오렌지 기본·피해 숫자"),
    ("ff8a3a", "orange_3", "선셋 오렌지 네온"),
    ("ffc48a", "orange_4", "오렌지 하이라이트·크림 대용"),
    # 솔라 옐로 3단(최암은 orange_1 공유)
    ("d9a01a", "yellow_2", "금화 기본·골드"),
    ("ffe03a", "yellow_3", "솔라 옐로 네온·강조 UI"),
    ("fff7b0", "yellow_4", "옐로 하이라이트·크림"),
    # 중성(회보라) + 순백 대용
    ("5a5478", "mauve_1", "회보라 어두움·비활성 UI·회색 피부 그림자"),
    ("9a93b8", "mauve_2", "회보라 기본·회색 피부·금속"),
    ("f2eefa", "white", "순백 대용·눈 흰자·텍스트 기본"),
]
assert len(COLORS) == 32, len(COLORS)
IDX = {name: i for i, (_, name, _) in enumerate(COLORS)}

RAMPS = {   # 어두움 → 밝음 (팔레트 인덱스)
    "bg": ["void", "midnight", "indigo", "deep_purple", "ultra_dark"],
    "magenta": ["plum", "magenta_1", "magenta_2", "magenta_3", "magenta_4"],
    "cyan": ["ink_purple", "cyan_1", "cyan_2", "cyan_3", "cyan_4"],
    "lime": ["ink_purple", "lime_1", "lime_2", "lime_3", "lime_4"],
    "violet": ["ink_purple", "ultra_dark", "violet_2", "violet_3", "violet_4"],
    "orange": ["plum", "orange_1", "orange_2", "orange_3", "orange_4"],
    "yellow": ["orange_1", "yellow_2", "yellow_3", "yellow_4"],
    "mauve": ["ink_purple", "mauve_1", "mauve_2", "white"],
}
PRIMARY = {  # 색 → 선택적 아웃라인이 따르는 대표 램프
    "void": "bg", "midnight": "bg", "indigo": "bg", "deep_purple": "bg", "ultra_dark": "violet",
    "plum": "magenta", "ink_purple": "mauve",
    "magenta_1": "magenta", "magenta_2": "magenta", "magenta_3": "magenta", "magenta_4": "magenta",
    "cyan_1": "cyan", "cyan_2": "cyan", "cyan_3": "cyan", "cyan_4": "cyan",
    "lime_1": "lime", "lime_2": "lime", "lime_3": "lime", "lime_4": "lime",
    "violet_2": "violet", "violet_3": "violet", "violet_4": "violet",
    "orange_1": "orange", "orange_2": "orange", "orange_3": "orange", "orange_4": "orange",
    "yellow_2": "yellow", "yellow_3": "yellow", "yellow_4": "yellow",
    "mauve_1": "mauve", "mauve_2": "mauve", "white": "mauve",
}
NEON = ["magenta_3", "cyan_3", "lime_3", "violet_3", "orange_3", "yellow_3"]
WARM = ["magenta", "orange", "yellow"]
COOL = ["cyan", "lime", "violet"]
CYCLE = {
    "bg_glow": ["magenta_3", "violet_3", "cyan_3", "lime_3"],          # 배경 네온 윤곽 순환(4단)
    "bg_deep": ["indigo", "deep_purple", "ultra_dark", "deep_purple"],  # 배경 심도 파동
    "rainbow": ["magenta_3", "orange_3", "yellow_3", "lime_3", "cyan_3", "violet_3"],  # 로고·에지 면·만화경
}


def rgb(h):
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def lum(c):
    def ch(v):
        v /= 255.0
        return v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4
    r, g, b = c
    return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b)


def contrast(a, b):
    la, lb = lum(a), lum(b)
    hi, lo = max(la, lb), min(la, lb)
    return (hi + 0.05) / (lo + 0.05)


def hsv(c):
    r, g, b = [v / 255.0 for v in c]
    h, s, v = colorsys.rgb_to_hsv(r, g, b)
    return round(h * 360), round(s * 100), round(v * 100)


def lab_L(c):
    y = lum(c)
    return 116 * (y ** (1 / 3)) - 16 if y > 0.008856 else 903.3 * y


def write_files():
    with open(os.path.join(ROOT, "palette", "trip32.hex"), "w") as f:
        for h, _, _ in COLORS:
            f.write(h + "\n")
    ramps = {k: [IDX[n] for n in v] for k, v in RAMPS.items()}
    j = {"note": "ART_BIBLE §2.1. ramps: 어두움→밝음 팔레트 인덱스. primary: 색 인덱스 → 선택적 아웃라인이 따르는 램프. "
                 "neon: §2.3 네온 6색. warm/cool: 앞면/뒷면 계열(§2.4). cycle: 팔레트 사이클링 그룹(§6.4). outline: 외곽선 색(§3). names: 인덱스→이름.",
         "ramps": ramps, "primary": {str(IDX[k]): v for k, v in PRIMARY.items()},
         "neon": [IDX[n] for n in NEON], "warm": WARM, "cool": COOL,
         "cycle": {k: [IDX[n] for n in v] for k, v in CYCLE.items()},
         "outline": {"char": IDX["ink_purple"], "warm": IDX["plum"], "cool": IDX["ultra_dark"]},
         "names": [n for _, n, _ in COLORS]}
    with open(os.path.join(ROOT, "palette", "trip32_ramps.json"), "w", encoding="utf-8") as f:
        json.dump(j, f, ensure_ascii=False, indent=1)
        f.write("\n")


def text_color(c):
    return (5, 3, 15) if lab_L(c) > 55 else (242, 238, 250)


def strip_png(path):
    S = 36
    font = ImageFont.load_default()
    bg = rgb(COLORS[IDX["indigo"]][0])
    rows_contrast = NEON + ["white", "mauve_2", "yellow_4", "cyan_4", "magenta_4", "orange_2", "lime_2", "violet_2", "mauve_1", "yellow_2"]
    W = 32 * S + 16
    H = S * 2 + 20 + len(RAMPS) * (S + 6) + 40 + len(rows_contrast) * 18 + 40
    im = Image.new("RGB", (W, H), bg)
    d = ImageDraw.Draw(im)
    # 1) 32색 스트립 (아래: 인덱스, L*)
    for i, (h, name, _) in enumerate(COLORS):
        x = 8 + i * S
        d.rectangle([x, 8, x + S - 2, 8 + S], fill=rgb(h))
        d.text((x + 2, 8 + S + 2), "%02d" % i, fill=(242, 238, 250), font=font)
        d.text((x + 2, 8 + S + 12), "%d" % round(lab_L(rgb(h))), fill=(154, 147, 184), font=font)
    y = S * 2 + 20
    # 2) 램프(한 줄 한 램프) + 램프로 칠한 구슬 샘플(최암=외곽, 중간=기본, 그림자, 하이라이트)
    for name, lst in RAMPS.items():
        d.text((8, y + 10), name, fill=(242, 238, 250), font=font)
        for k, n in enumerate(lst):
            x = 80 + k * (S + 2)
            c = rgb(COLORS[IDX[n]][0])
            d.rectangle([x, y, x + S, y + S], fill=c)
            d.text((x + 2, y + 2), "%d" % IDX[n], fill=text_color(c), font=font)
        x0 = 80 + 6 * (S + 2)
        cx, cy, r = x0 + 18, y + 18, 16
        base = lst[len(lst) // 2]
        shade = lst[max(1, len(lst) // 2 - 1)]
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=rgb(COLORS[IDX[lst[0]]][0]))
        d.ellipse([cx - r + 2, cy - r + 2, cx + r - 2, cy + r - 2], fill=rgb(COLORS[IDX[base]][0]))
        d.pieslice([cx - r + 2, cy - r + 2, cx + r - 2, cy + r - 2], 20, 160, fill=rgb(COLORS[IDX[shade]][0]))
        d.ellipse([cx - 7, cy - 10, cx - 2, cy - 5], fill=rgb(COLORS[IDX[lst[-1]]][0]))
        # 같은 구슬을 midnight 배경 위에도
        d.rectangle([x0 + 44, y, x0 + 84, y + S], fill=rgb(COLORS[IDX["midnight"]][0]))
        cx2 = x0 + 64
        d.ellipse([cx2 - r, cy - r, cx2 + r, cy + r], fill=rgb(COLORS[IDX[lst[0]]][0]))
        d.ellipse([cx2 - r + 2, cy - r + 2, cx2 + r - 2, cy + r - 2], fill=rgb(COLORS[IDX[base]][0]))
        d.pieslice([cx2 - r + 2, cy - r + 2, cx2 + r - 2, cy + r - 2], 20, 160, fill=rgb(COLORS[IDX[shade]][0]))
        d.ellipse([cx2 - 7, cy - 10, cx2 - 2, cy - 5], fill=rgb(COLORS[IDX[lst[-1]]][0]))
        y += S + 6
    # 3) 대비비 표: 전경색 vs 어두운 바탕 6종
    y += 10
    d.text((8, y), "contrast vs bg (WCAG ratio):", fill=(242, 238, 250), font=font)
    y += 14
    cols = ["void", "midnight", "indigo", "deep_purple", "ultra_dark", "ink_purple"]
    for k, n in enumerate(cols):
        d.text((110 + k * 70, y), n[:10], fill=(154, 147, 184), font=font)
    y += 12
    for n in rows_contrast:
        c = rgb(COLORS[IDX[n]][0])
        d.rectangle([8, y, 100, y + 14], fill=c)
        d.text((10, y + 1), n, fill=text_color(c), font=font)
        for k, b in enumerate(cols):
            cr = contrast(c, rgb(COLORS[IDX[b]][0]))
            d.rectangle([110 + k * 70, y, 110 + k * 70 + 60, y + 14], fill=rgb(COLORS[IDX[b]][0]))
            d.text((112 + k * 70, y + 1), "%.1f" % cr, fill=c, font=font)
        y += 18
    im.save(path)
    return im


def table():
    print("| ID | HEX | 이름 | H | S | V | L* | 용도 |")
    print("|---|---|---|---|---|---|---|---|")
    for i, (h, n, u) in enumerate(COLORS):
        H, S, V = hsv(rgb(h))
        print("| T%02d | `#%s` | %s | %d | %d | %d | %d | %s |" % (i, h, n, H, S, V, round(lab_L(rgb(h))), u))
    print()
    bgs = ["void", "midnight", "indigo", "deep_purple", "ink_purple"]
    print("| 색 | " + " | ".join(bgs) + " |")
    print("|---|" + "---|" * len(bgs))
    for n in NEON + ["white", "mauve_2", "mauve_1", "orange_2", "violet_2", "yellow_2", "cyan_2", "lime_2", "magenta_2"]:
        c = rgb(COLORS[IDX[n]][0])
        print("| %s | " % n + " | ".join("%.1f" % contrast(c, rgb(COLORS[IDX[b]][0])) for b in bgs) + " |")
    print()
    for k, lst in RAMPS.items():
        Ls = [round(lab_L(rgb(COLORS[IDX[n]][0]))) for n in lst]
        print(k, Ls, "dL", [Ls[i + 1] - Ls[i] for i in range(len(Ls) - 1)])


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--no-write", action="store_true")
    ap.add_argument("--table", action="store_true")
    a = ap.parse_args()
    if not a.no_write:
        write_files()
    os.makedirs(os.path.join(ROOT, "out", "art"), exist_ok=True)
    strip_png(os.path.join(ROOT, "out", "art", "palette_trip32.png"))
    if a.table:
        table()
    print("ok")
