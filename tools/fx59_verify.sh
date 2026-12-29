#!/bin/bash
# FX59 검증 묶음: 스모크·감사를 차례로 돌려 out/fx59/verify_*.log 에 남긴다(서버 8355 가 떠 있어야 함).
W=/home/agent/work/tripflip
B=http://localhost:8355
cd $W
run() { name=$1; shift; timeout 900 docker run --rm --network host -v $W:/w -w /w lunch-pw:1 "$@" > $W/out/fx59/verify_$name.log 2>&1; echo "$name exit $?" >> $W/out/fx59/verify_summary.log; }
: > $W/out/fx59/verify_summary.log
run sw1 python3 tools/smoke_sw1.py $B
run c1 env BASE=$B python3 tools/smoke_c1.py
run t1 python3 tools/smoke_t1.py BASE=$B
run fx41 python3 tools/smoke_fx41.py $B
run ui_audit python3 tools/ui_audit.py $B
run tooltip_audit python3 tools/tooltip_audit.py $B
run layer_audit python3 tools/layer_audit.py $B
run resume python3 tools/resume_audit.py $B
echo done >> $W/out/fx59/verify_summary.log
