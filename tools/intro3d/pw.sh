#!/usr/bin/env bash
# 도커(lunch-pw:1)에서 임의 파이썬 도구 실행(낮은 우선순위). usage: bash tools/intro3d/pw.sh tools/intro3d/probe_culprit.py 256
set -euo pipefail
REPO="$(cd "$(dirname "$0")/../.." && pwd)"
exec docker run --rm --cpus="${INTRO3D_CPUS:-3}" --shm-size=1g --user "$(id -u):$(id -g)" -e HOME=/tmp \
  -v "$REPO:/w" -w /w "${INTRO3D_PW_IMAGE:-lunch-pw:1}" nice -n 19 python3 "$@"
