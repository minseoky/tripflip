#!/bin/bash
# FX18 스모크 실행: bash tools/fx18_run.sh pc|touch
W=/home/agent/work/tripflip
cd $W
timeout 300 docker run --rm --network host -v $W:/w -w /w --user "$(id -u):$(id -g)" -e HOME=/tmp lunch-pw:1 python3 tools/smoke_fx18.py http://localhost:8281 "$1" 2>&1 | tail -20
