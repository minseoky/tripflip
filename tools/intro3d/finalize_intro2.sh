#!/usr/bin/env bash
# INTRO2 마무리: 룩 비교 → 인코딩(webm·mp4·640×360 저화질) → 영상 확인 → 4K 정지(샷마다 3장). 각 단계 시간을 로그로.
set -euo pipefail
cd "$(dirname "$0")/../.."
t0=$(date +%s)
bash tools/intro3d/look_compare.sh 100,165
t1=$(date +%s)
INTRO3D_LOWQ=1 INTRO3D_LOWQ_SIZE=640:360 INTRO3D_LOWQ_NAME=360p30_lowq bash tools/intro3d/encode.sh out/intro2/frames out/intro2/intro_v2_1080p30
t2=$(date +%s)
bash tools/intro3d/probe_video.sh out/intro2/intro_v2_1080p30.mp4 out/intro2/frames
bash tools/intro3d/probe_video.sh out/intro2/intro_v2_1080p30.webm out/intro2/frames
t3=$(date +%s)
bash tools/intro3d/render.sh --frames 10,60,115,130,158,195,230,300,350,380,410,449 --w 3840 --h 2160 --ss 1 --out out/intro2/stills4k --prefix k4_ --timing out/intro2/render_4k.json
t4=$(date +%s)
echo "finalize_sec look=$((t1 - t0)) encode=$((t2 - t1)) probe=$((t3 - t2)) stills4k=$((t4 - t3))"
