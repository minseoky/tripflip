#!/usr/bin/env bash
# INTRO3C 조정 루프 한 번: 생성기 → 1080p 표본 프레임 렌더 → 휘도·팔레트·보라 표 + 3×3 시트.
# usage: INTRO3C_KNOB='{"exposureEnd":1.4}' bash tools/intro3d/intro3c_iter.sh [frames] [outdir]
set -e
cd "$(dirname "$0")/../.."
FR="${1:-1110,1160,1230,1289,1350,1384,1428,1460,1499}"
OUT="${2:-out/intro3/c/probe}"
node --import ./tools/intro3d/test/register.mjs tools/intro3d/intro3c_build.mjs > /dev/null
rm -f "$OUT"/f_*.png
bash tools/intro3d/render.sh --frames "$FR" --out "$OUT" --timing "$OUT/timing.json" | tail -1
nice -n 19 python3 tools/intro3d/intro3c_probe.py "$OUT"/f_*.png
nice -n 19 python3 tools/intro3d/intro3c_sheet.py "$OUT" "$OUT/../probe_sheet.png"
