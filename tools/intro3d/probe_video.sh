#!/usr/bin/env bash
# 인코딩 결과 확인: 스트림 정보(프레임 수·코덱·오디오 없음) + 지정 프레임을 PNG 로 뽑아 압축 화질 육안 검토, 원본 대비 PSNR/SSIM
# usage: bash tools/intro3d/probe_video.sh out/intro2/intro_v2_1080p30.mp4 [frames_dir=out/intro2/frames]
set -euo pipefail
REPO="$(cd "$(dirname "$0")/../.." && pwd)"
V="$1"; FR="${2:-out/intro2/frames}"; CK="$(dirname "$V")/video_check"
IMG="${INTRO3D_FFMPEG_IMAGE:-rlyeh-ffmpeg:latest}"
d() { docker run --rm --cpus=2 --user "$(id -u):$(id -g)" -v "$REPO:/w" -w /w --entrypoint "$1" "$IMG" "${@:2}"; }
d ffprobe -v error -count_frames -show_entries stream=codec_type,codec_name,width,height,pix_fmt,nb_read_frames,r_frame_rate:format=duration,size -of compact "$V"
base="$(basename "$V")"
mkdir -p "$REPO/$CK"
for n in ${INTRO3D_PROBE_FRAMES:-60 158 240 300 405 449}; do
  d ffmpeg -hide_banner -loglevel error -y -i "$V" -vf "select=eq(n\,$n)" -vframes 1 "$CK/${base}_$n.png"
done
d ffmpeg -hide_banner -i "$V" -framerate 30 -i "$FR/f_%04d.png" -lavfi "[0:v]format=yuv444p[a];[1:v]format=yuv444p[b];[a][b]ssim" -f null - 2>&1 | grep -E "SSIM" || true
