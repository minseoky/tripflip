#!/bin/bash
# FX26 검수 묶음(서버 8292 필요: bash tools/fx26_srv.sh start). 각 로그는 out/fx26/chk_*.log.
W=/home/agent/work/tripflip
B=http://localhost:8292
D="docker run --rm --network host -v $W:/w -w /w lunch-pw:1"
cd $W
run() { name=$1; shift; timeout 560 $D "$@" > out/fx26/chk_$name.log 2>&1; echo "$name exit $?" >> out/fx26/chk_summary.log; }
: > out/fx26/chk_summary.log
run layer python3 tools/layer_audit.py $B
run ui python3 tools/ui_audit.py $B --quick
run tooltip python3 tools/tooltip_audit.py $B --quick
run resume python3 tools/resume_audit.py $B
run sw1 python3 tools/smoke_sw1.py BASE=$B
run t1 python3 tools/smoke_t1.py BASE=$B
BASE=$B run c1 env BASE=$B python3 tools/smoke_c1.py
echo finished >> out/fx26/chk_summary.log
