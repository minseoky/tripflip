#!/usr/bin/env bash
# INTRO1/INTRO2 인코딩: PNG 프레임 → VP9 webm + H.264 mp4(yuv420p), 무음(-an)·자막 없음. rlyeh-ffmpeg 도커 이미지 사용.
# usage: bash tools/intro3d/encode.sh [frames_dir=out/intro2/frames] [out_base=out/intro2/intro_v2_1080p30]
#   추가: INTRO3D_LOWQ=1 이면 저화질 대체본(webm 만) 도 만든다. 크기는 INTRO3D_LOWQ_SIZE(기본 960:540; INTRO2 는 640:360 — lofi·S4 의 내부 격자와 같아 3×3 칸이 그대로 1 px)
set -euo pipefail
REPO="$(cd "$(dirname "$0")/../.." && pwd)"
FR="${1:-out/intro2/frames}"
OUT="${2:-out/intro2/intro_v2_1080p30}"
PASS="$(dirname "$OUT")/vp9pass"
LQ="${INTRO3D_LOWQ_SIZE:-960:540}"
LQN="${INTRO3D_LOWQ_NAME:-540p30_lowq}"
IMG="${INTRO3D_FFMPEG_IMAGE:-rlyeh-ffmpeg:latest}"
run() { docker run --rm --cpus="${INTRO3D_CPUS:-3}" --user "$(id -u):$(id -g)" -v "$REPO:/w" -w /w --entrypoint nice "$IMG" -n 19 ffmpeg -hide_banner -loglevel error -y "$@"; }
t0=$(date +%s)
# VP9: 2패스 CRF(품질 우선). 픽셀화 구간 경계가 뭉개지지 않도록 CRF 24, 키프레임 2초.
run -framerate 30 -i "$FR/f_%04d.png" -c:v libvpx-vp9 -pix_fmt yuv420p -b:v 0 -crf 24 -row-mt 1 -g 60 -pass 1 -an -f null -passlogfile "$PASS" /dev/null
run -framerate 30 -i "$FR/f_%04d.png" -c:v libvpx-vp9 -pix_fmt yuv420p -b:v 0 -crf 24 -row-mt 1 -g 60 -pass 2 -an -passlogfile "$PASS" "$OUT.webm"
t1=$(date +%s)
# H.264: High, CRF 16, slow, yuv420p(브라우저·스팀 호환), faststart
run -framerate 30 -i "$FR/f_%04d.png" -c:v libx264 -preset slow -crf 16 -pix_fmt yuv420p -profile:v high -g 60 -movflags +faststart -an "$OUT.mp4"
t2=$(date +%s)
rm -f "$REPO/$PASS"*.log
if [ "${INTRO3D_LOWQ:-0}" = "1" ]; then
  run -framerate 30 -i "$FR/f_%04d.png" -vf "scale=$LQ:flags=area" -c:v libvpx-vp9 -pix_fmt yuv420p -b:v 0 -crf 34 -row-mt 1 -g 60 -an "${OUT/1080p30/$LQN}.webm"
fi
t3=$(date +%s)
echo "encode_sec vp9=$((t1 - t0)) h264=$((t2 - t1)) lowq=$((t3 - t2))"
ls -l "$REPO/$OUT".* "$REPO/${OUT/1080p30/$LQN}".webm 2>/dev/null || true
