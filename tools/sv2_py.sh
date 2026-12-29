#!/bin/bash
# SV2: Playwright 컨테이너에서 파이썬 스크립트 실행. usage: bash tools/sv2_py.sh <script.py> [args...]
cd /home/agent/work/tripflip
mkdir -p out/sv2
docker run --rm --network host --user "$(id -u):$(id -g)" -e HOME=/tmp -v "$PWD":/w -w /w lunch-pw:1 python3 "$@"
