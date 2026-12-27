#!/bin/bash
# T1 스모크 실행기: bash tools/t1_smoke.sh [pc|port]   (서버: bash tools/t1_srv.sh start)
VP=${1:-pc}
cd /home/agent/work/tripflip
docker run --rm --network host -v /home/agent/work/tripflip:/w -w /w lunch-pw:1 python3 tools/smoke_t1.py BASE=http://localhost:8275 VP=$VP
