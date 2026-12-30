#!/usr/bin/env bash
# INTRO2B 정지 프레임: 원본(lofi.global 끔) + 전역 저해상도 3단계(360/216/135)를 같은 프레임으로.
# usage: bash tools/intro3d/intro2b_stills.sh [frames] [levels]
set -euo pipefail
REPO="$(cd "$(dirname "$0")/../.." && pwd)"
FR="${1:-60,61,62,165,166,167,285,286,287,400,401,402}"
LV="${2:-0 360 216 135}"
mkdir -p "$REPO/out/intro2b/stills"
for gh in $LV; do
  bash "$REPO/tools/intro3d/render.sh" --frames "$FR" --gh "$gh" --out "out/intro2b/stills" --prefix "g${gh}_" --timing "out/intro2b/stills/timing_g${gh}.json"
done
