#!/bin/bash
# FX30 검수 2차(긴 타임아웃, 개별 실행). 로그 out/fx30/chk2_*.log, 요약 chk2_summary.log
W=/home/agent/work/tripflip
B=http://localhost:8306
D="docker run --rm --network host -v $W:/w -w /w lunch-pw:1"
cd $W
: > out/fx30/chk2_summary.log
run() { name=$1; shift; timeout 1700 $D "$@" > out/fx30/chk2_$name.log 2>&1; echo "$name exit $?" >> out/fx30/chk2_summary.log; }
run tooltip python3 tools/tooltip_audit.py $B --quick
run resume python3 tools/resume_audit.py $B
run sw1 python3 tools/smoke_sw1.py BASE=$B
run t1 python3 tools/smoke_t1.py BASE=$B
run c1 env BASE=$B python3 tools/smoke_c1.py
run ui python3 tools/ui_audit.py $B --quick
echo finished >> out/fx30/chk2_summary.log
