#!/usr/bin/env bash
# INTRO2 룩 비교 시트: lofi 0 / 0.3 / 0.55 / 0.8 을 같은 프레임(S1 한 장·S2 한 장)에 — 취향 조정 포인트.
# usage: bash tools/intro3d/look_compare.sh [frames=100,165]
set -euo pipefail
FR="${1:-100,165}"
D=out/intro2/look
mkdir -p "$D"
for v in 0 0.3 0.55 0.8; do
  bash tools/intro3d/render.sh --frames "$FR" --lofi "$v" --out "$D" --prefix "v${v}_f_" --timing '' | tail -1
done
S="python3 tools/intro3d/review_sheets.py lookcmp --frames $D --values 0,0.3,0.55,0.8 --list $FR"
$S --scale 0.5 --out out/intro2/look_compare_full.png --title "lofi 0 / 0.3 / 0.55 (default) / 0.8 - full frame, 1/2 scale"
$S --box 560,250,640,360 --scale 1.5 --out out/intro2/look_compare_crop.png --title "lofi 0 / 0.3 / 0.55 (default) / 0.8 - center 640x360 crop x1.5 (nearest)"
