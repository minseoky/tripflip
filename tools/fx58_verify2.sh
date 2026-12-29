#!/bin/bash
# FX58 검증 2차(sw1 은 BASE= 인자, 나머지 감사). 포트 8354.
W=/home/agent/work/tripflip
B=http://127.0.0.1:8354
cd $W
run() { n=$1; shift; timeout 400 docker run --rm --network host -e BASE=$B -v $W:/w -w /w lunch-pw:1 python3 "$@" > out/fx58/verify_$n.log 2>&1; echo "$n rc=$?"; }
run sw1 tools/smoke_sw1.py BASE=$B
run layer_audit tools/layer_audit.py $B
run resume_audit tools/resume_audit.py $B
run tooltip_audit tools/tooltip_audit.py $B --fx41
