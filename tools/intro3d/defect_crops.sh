#!/usr/bin/env bash
# INTRO2 수정 전 결함 크롭(손 2배·컵라면 3배). usage: bash tools/intro3d/defect_crops.sh [frames_dir] [out_dir]
set -euo pipefail
D="${1:-out/intro2/frames_before}"
O="${2:-out/intro2/defects_before}"
S="python3 tools/intro3d/review_sheets.py strip --frames $D"
mkdir -p "$O"
# 손 크롭은 1080p 원본에서 잘라 2배 최근접(검토 기준 2~4배)
$S --out "$O/hand_s2_reach_x2.png" --list 140,150,158 --box 700,330,420,300 --scale 2
$S --out "$O/hand_s2_lift_x2.png" --list 176,195,209 --box 880,60,480,440 --scale 2
$S --out "$O/hand_s3_x2.png" --list 230,250 --box 980,720,660,340 --scale 2
$S --out "$O/ramen_x3.png" --list 150,176 --box 620,30,260,230 --scale 3
