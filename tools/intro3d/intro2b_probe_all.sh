#!/usr/bin/env bash
# INTRO2B 인코딩 확인: 6개 mp4 스트림·SSIM(vs PNG) + 165·286 프레임 추출 → out/intro2b/video_check
set -uo pipefail
REPO="$(cd "$(dirname "$0")/../.." && pwd)"
export INTRO3D_PROBE_FRAMES="165 286"
for v in 1 2 3; do
  for s in "" "_444"; do
    echo "== lowres_v$v$s"
    bash "$REPO/tools/intro3d/probe_video.sh" "out/intro2b/lowres_v$v$s.mp4" "out/intro2b/frames_v$v" 2>&1 | tail -2
  done
done
