#!/bin/bash
# T1: v1 튜토리얼 회귀(K6 스모크)를 포트 8275 서버로 실행. usage: bash tools/t1_k6.sh [pc|land]
VP=${1:-pc}
cd /home/agent/work/tripflip
docker run --rm --network host -v /home/agent/work/tripflip:/w -w /w lunch-pw:1 python3 tools/smoke_k6.py BASE=http://localhost:8275 VP=$VP
