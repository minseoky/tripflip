#!/usr/bin/env bash
# INTRO4A 임시: 도커(lunch-pw:1)에서 파이썬 스크립트 실행. usage: bash _4a_run.sh tools/intro3d/_4a_render.py args...
set -euo pipefail
REPO="$(cd "$(dirname "$0")/../.." && pwd)"
exec docker run --rm --cpus=3 --shm-size=1g \
  --user "$(id -u):$(id -g)" -e HOME=/tmp \
  -v "$REPO:/w" -w /w lunch-pw:1 \
  nice -n 19 python3 "$@"
