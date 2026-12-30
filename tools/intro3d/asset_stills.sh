#!/usr/bin/env bash
# INTRO3A 자산 정지 렌더 래퍼(도커 lunch-pw:1, --cpus 3, nice 19). 이어서 시트·보라 비율: python3 tools/intro3d/asset_sheets.py
# usage: bash tools/intro3d/asset_stills.sh [envelopes photo_frame bag_held pinch_b pinch_c arrival phone fold]
set -euo pipefail
REPO="$(cd "$(dirname "$0")/../.." && pwd)"
IMG="${INTRO3D_PW_IMAGE:-lunch-pw:1}"
exec docker run --rm --cpus="${INTRO3D_CPUS:-3}" --shm-size=1g \
  --user "$(id -u):$(id -g)" -e HOME=/tmp \
  -v "$REPO:/w" -w /w "$IMG" \
  nice -n 19 python3 tools/intro3d/asset_stills.py "$@"
