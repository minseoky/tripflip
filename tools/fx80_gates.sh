#!/bin/bash
# FX80b 검증 게이트 2차(1차 실패분 재실행): BASE 는 환경변수, out/ 가 root 소유라 docker 는 root 로. 결과 out/fx80/gates2.log
W=/home/agent/work/tripflip
B=http://127.0.0.1:8387
L=$W/out/fx80/gates2.log
cd $W
: > $L
run() { n=$1; shift; echo "=== $n" >> $L; nice "$@" > $W/out/fx80/h_$n.log 2>&1; echo "--- $n exit $?" >> $L; tail -5 $W/out/fx80/h_$n.log >> $L; }
D="docker run --rm --network host -e BASE=$B -v $W:/w -w /w lunch-pw:1"
run slop node tools/slop_lint.mjs --fail-on error --baseline data/slop_baseline.json
run sw1 $D python3 tools/smoke_sw1.py $B
run c1 $D python3 tools/smoke_c1.py $B
run t1 $D python3 tools/smoke_t1.py $B
run fx41 $D python3 tools/smoke_fx41.py $B
run ui_audit $D python3 tools/ui_audit.py $B --quick
run tooltip $D python3 tools/tooltip_audit.py $B --quick
run layer $D python3 tools/layer_audit.py $B
run resume $D python3 tools/resume_audit.py $B
echo ALLDONE >> $L
