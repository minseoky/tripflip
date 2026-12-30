#!/usr/bin/env bash
# INTRO1 렌더 래퍼: 도커(lunch-pw:1) 안에서 render_frames.py 를 낮은 우선순위로 돌린다.
# usage: bash tools/intro3d/render.sh --frames 0-449 [--w 3840 --h 2160 --prefix k4_ --out out/intro1/stills4k] [--verify] ...
# 호스트 부하 배려: --cpus=3, nice 19, 크롬 1개. 출력 파일은 호스트 사용자 소유.
set -euo pipefail
REPO="$(cd "$(dirname "$0")/../.." && pwd)"
IMG="${INTRO3D_PW_IMAGE:-lunch-pw:1}"
exec docker run --rm --cpus="${INTRO3D_CPUS:-3}" --shm-size=1g \
  --user "$(id -u):$(id -g)" -e HOME=/tmp \
  -v "$REPO:/w" -w /w "$IMG" \
  nice -n 19 python3 tools/intro3d/render_frames.py "$@"
