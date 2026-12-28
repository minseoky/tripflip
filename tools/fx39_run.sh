#!/bin/bash
# FX39 스모크 실행기.  usage: bash tools/fx39_run.sh [pc|touch] [relics|plain]
W=/home/agent/work/tripflip
cd $W
timeout 300 docker run --rm --network host --user "$(id -u):$(id -g)" -e HOME=/tmp -e BASE=${BASE:-http://127.0.0.1:8315} -v $W:/w -w /w lunch-pw:1 python3 tools/smoke_fx39.py "${1:-pc}" "${2:-relics}" 2>&1 | tail -25
