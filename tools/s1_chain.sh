#!/bin/bash
# S1 회귀 체인(포트 8271 서버 가정). 결과는 out/s1/<이름>.log, 요약은 out/s1/chain.txt
W=/home/agent/work/tripflip
B=http://127.0.0.1:8271
cd $W
run() { n=$1; shift; docker run --rm --network host -v $W:/w -w /w lunch-pw:1 python3 "$@" > out/s1/$n.log 2>&1; echo "$n exit=$? pass=$(grep -c '^PASS' out/s1/$n.log) fail=$(grep -c '^FAIL' out/s1/$n.log)" >> out/s1/chain.txt; }
rm -f out/s1/chain.txt
run k5 tools/smoke_k5.py $B
run k6 tools/smoke_k6.py $B
run k7 tools/smoke_k7.py BASE=$B
run k8 tools/smoke_k8.py $B pc
run k12 tools/smoke_k12.py BASE=$B
run k13 tools/smoke_k13.py $B all
run k16 tools/smoke_k16.py $B
run ui_audit tools/ui_audit.py $B --quick
run tooltip_audit tools/tooltip_audit.py $B --quick
run resume_audit tools/resume_audit.py $B
echo chain-done >> out/s1/chain.txt
