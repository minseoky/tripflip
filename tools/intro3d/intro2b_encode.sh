#!/usr/bin/env bash
# INTRO2B 메일 첨부용 인코딩: out/intro2b/frames_vN(1920×1080, 이미 정수배 최근접 확대) → lowres_vN.mp4
# H.264 High yuv420p CRF 18(호환 — 폰·QuickTime·메일 미리보기), 9 MB 넘으면 CRF 를 2씩 올림. 무음·30 fps·faststart.
# 비교용 yuv444p(High 4:4:4, 크로마 번짐 없음 — 일부 플레이어 미지원)도 _444.mp4 로.
# 프레임은 손대지 않는다(scale 필터 없음): 이미 1920×1080 최근접 확대본이라 재확대하면 같은 그림 — 크기 조정 필터가 끼면 번짐만 생긴다.
# usage: bash tools/intro3d/intro2b_encode.sh [1 2 3]
set -euo pipefail
REPO="$(cd "$(dirname "$0")/../.." && pwd)"
IMG="${INTRO3D_FFMPEG_IMAGE:-rlyeh-ffmpeg:latest}"
LIMIT=$((9 * 1000 * 1000))
run() { docker run --rm --cpus="${INTRO3D_CPUS:-3}" --user "$(id -u):$(id -g)" -v "$REPO:/w" -w /w --entrypoint nice "$IMG" -n 19 ffmpeg -hide_banner -loglevel error -y "$@"; }
for v in ${@:-1 2 3}; do
  FR="out/intro2b/frames_v$v"
  OUT="out/intro2b/lowres_v$v"
  crf=18
  while :; do
    run -framerate 30 -i "$FR/f_%04d.png" -c:v libx264 -preset slow -crf "$crf" -pix_fmt yuv420p -profile:v high -g 60 -movflags +faststart -an "$OUT.mp4"
    sz=$(stat -c %s "$REPO/$OUT.mp4")
    if [ "$sz" -le "$LIMIT" ] || [ "$crf" -ge 34 ]; then break; fi
    crf=$((crf + 2))
  done
  echo "v$v yuv420p crf=$crf bytes=$sz"
  crf4=$crf
  while :; do
    run -framerate 30 -i "$FR/f_%04d.png" -c:v libx264 -preset slow -crf "$crf4" -pix_fmt yuv444p -profile:v high444 -g 60 -movflags +faststart -an "${OUT}_444.mp4"
    sz4=$(stat -c %s "$REPO/${OUT}_444.mp4")
    if [ "$sz4" -le "$LIMIT" ] || [ "$crf4" -ge 34 ]; then break; fi
    crf4=$((crf4 + 2))
  done
  echo "v$v yuv444p crf=$crf4 bytes=$sz4"
done
