#!/usr/bin/env bash
# INTRO3D 프록시 러프(새 연출 방향 확인용, ≤ 10 s): 구간을 540p 로 렌더 → H.264 mp4(30 fps) + 매 6프레임 시트. 프레임 PNG 는 지운다.
# usage: bash tools/intro3d/intro3d_proxy.sh [range=900-1109] [out_base=out/intro3/d/proxy_c6]
set -euo pipefail
cd "$(dirname "$0")/../.."
RANGE="${1:-900-1109}"
OUT="${2:-out/intro3/d/proxy_c6}"
FR="$OUT.frames"
mkdir -p "$FR"
rm -f "$FR"/f_*.png
bash tools/intro3d/render.sh --w 960 --h 540 --frames "$RANGE" --out "$FR" --timing "$FR/timing.json" | tail -1
A="${RANGE%-*}"
docker run --rm --cpus=2 --user "$(id -u):$(id -g)" -v "$PWD:/w" -w /w --entrypoint nice rlyeh-ffmpeg:latest -n 19 ffmpeg -hide_banner -loglevel error -y \
  -framerate 30 -start_number "$A" -i "$FR/f_%04d.png" -c:v libx264 -preset medium -crf 22 -pix_fmt yuv420p -an "$OUT.mp4"
nice -n 19 python3 tools/intro3d/intro3c_sheet.py "$FR" "$OUT"_sheet.png --cols 6 --step 6 --range "$RANGE"
rm -f "$FR"/f_*.png
ls -l "$OUT.mp4"
