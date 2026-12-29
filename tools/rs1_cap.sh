#!/bin/bash
# RS1 캡처 실행기.  usage: bash tools/rs1_cap.sh pc|touch   (서버: tools/rs1_srv.sh start)
W=/home/agent/work/tripflip
docker run --rm --network host --user $(id -u):$(id -g) -e HOME=/tmp -v $W:/w -w /w lunch-pw:1 timeout 55 python3 tools/rs1_shots.py http://127.0.0.1:8331 ${1:-pc} 2>&1 | tail -20
