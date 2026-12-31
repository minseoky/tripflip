#!/usr/bin/env bash
# INTRO3E 러프 영상(주인님 검토 ②, 메일 첨부): 540p 프레임(960×540, 이미 전역 격자 정수배 최근접 확대) → H.264 High yuv420p 무음 mp4.
# CRF 18 에서 시작해 9.5 MB(메일 10 MB 한도 여유)를 넘으면 2씩 올린다. scale 필터 없음(재확대는 번짐만 만든다). 30 fps·faststart.
# usage: bash tools/intro3d/intro3e_encode.sh <frames_dir> <out_base>   (예: out/intro3/e/frames out/intro3/rough_540p30)
set -euo pipefail
REPO="$(cd "$(dirname "$0")/../.." && pwd)"
IMG="${INTRO3D_FFMPEG_IMAGE:-rlyeh-ffmpeg:latest}"
FR="${1:?frames dir}"; OUT="${2:?out base}"
LIMIT=$((95 * 100 * 1000))
run() { docker run --rm --cpus="${INTRO3D_CPUS:-3}" --user "$(id -u):$(id -g)" -v "$REPO:/w" -w /w --entrypoint nice "$IMG" -n 19 ffmpeg -hide_banner -loglevel error -y "$@"; }
crf=18
while :; do
  run -framerate 30 -i "$FR/f_%04d.png" -c:v libx264 -preset slow -crf "$crf" -pix_fmt yuv420p -profile:v high -g 60 -movflags +faststart -an "$OUT.mp4"
  sz=$(stat -c %s "$REPO/$OUT.mp4")
  if [ "$sz" -le "$LIMIT" ] || [ "$crf" -ge 36 ]; then break; fi
  crf=$((crf + 2))
done
echo "{\"out\": \"$OUT.mp4\", \"crf\": $crf, \"bytes\": $sz}"
