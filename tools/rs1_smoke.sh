#!/bin/bash
# RS1: 스모크 실행기(포트 8331).  usage: bash tools/rs1_smoke.sh smoke_sw1.py|smoke_c1.py|resume_audit.py [tail줄수]
W=/home/agent/work/tripflip
B=http://127.0.0.1:8331
docker run --rm --network host --user $(id -u):$(id -g) -e HOME=/tmp -e BASE=$B -v $W:/w -w /w lunch-pw:1 timeout 280 python3 tools/$1 $B BASE=$B 2>&1 | tail -${2:-15}
