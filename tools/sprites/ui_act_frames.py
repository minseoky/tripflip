#!/usr/bin/env python3
"""UIQ2 막별 패널 프레임 8종 → assets/ui/ui_frame_act_<tag>.png (+json). ui_frame_panel 과 같은 24×24 9-slice 구조에 링 색만 다르다.
설계서 §5.3 의 "UI 프레임(외곽/내부)" 열. 사용처 매핑은 data/v2/act_palette.json 의 frame 칸, 읽기는 gfx/actpalette.js.
    python3 tools/sprites/ui_act_frames.py        (결정론, 다시 돌려도 같은 결과)
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ui  # noqa: E402
from uikit import *  # noqa: F401,F403,E402

# tag: (외곽 링, 안쪽 링, 모서리 하이라이트, 설명)
VARIANTS = {
    "gold": (OR1, YE2, YE3, "2막·최종막 일반 / 1막 정예 — orange_1·yellow_2 금테"),
    "lime": (LI1, LI3, LI4, "1막 보스 — 산성 달 lime_1·lime_3"),
    "plum": (PLUM, MAG2, MAG3, "2막 정예 — 모래 폭풍 plum·magenta_2"),
    "nightcy": (CY1, CY3, CY4, "2막 보스 — 밤 사막 cyan_1·cyan_3"),
    "cyan": (CY1, CY2, CY3, "3막 일반 — cyan_1·cyan_2"),
    "ember": (OR1, OR3, OR4, "3막 정예 — orange_1·orange_3"),
    "magenta": (MAG1, MAG3, MAG4, "3막 보스 — 저주 보스 유일한 마젠타 프레임 magenta_1·magenta_3"),
    "mauve": (MAU1, INDIGO, MAU2, "허브·메타 중립 — mauve_1·indigo"),
}


def main():
    for tag, (outer, inner, hi, desc) in VARIANTS.items():
        im = ui.ring_frame([outer, inner], MIDNIGHT, INDIGO, VOID, hi)
        ui.emit(im, "ui_frame_act_" + tag, slice=8, desc="막 프레임 — " + desc)
    return [("ui_frame_act_" + t) for t in VARIANTS]


if __name__ == "__main__":
    for a in main():
        print(a)
