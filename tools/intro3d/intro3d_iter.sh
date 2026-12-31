#!/usr/bin/env bash
# INTRO3D 조정 루프 한 번: 생성기 → 540p 표본 프레임 렌더 → 시트(4열).
# usage: INTRO3D_KNOB='{"pitchBlend":0.4}' bash tools/intro3d/intro3d_iter.sh [frames] [outdir] [w h]
set -e
cd "$(dirname "$0")/../.."
FR="${1:-640,700,740,770,800,830,850,870,885,899,950,980}"
OUT="${2:-out/intro3/d/probe}"
W="${3:-960}"; H="${4:-540}"
node --import ./tools/intro3d/test/register.mjs tools/intro3d/intro3d_build.mjs | tail -4
mkdir -p "$OUT"
rm -f "$OUT"/f_*.png
bash tools/intro3d/render.sh --w "$W" --h "$H" --frames "$FR" --out "$OUT" --timing "$OUT/timing.json" | tail -1
nice -n 19 python3 tools/intro3d/intro3c_sheet.py "$OUT" "$OUT/../$(basename "$OUT")_sheet.png" --cols 4
