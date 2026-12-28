#!/bin/bash
# FX30 검수 묶음(서버 8306 필요: bash tools/fx30_srv.sh start). 각 로그는 out/fx30/chk_*.log.
W=/home/agent/work/tripflip
B=http://localhost:8306
D="docker run --rm --network host -v $W:/w -w /w lunch-pw:1"
cd $W
mkdir -p out/fx30
run() { name=$1; shift; timeout 560 nice $D "$@" > out/fx30/chk_$name.log 2>&1; echo "$name exit $?" >> out/fx30/chk_summary.log; }
: > out/fx30/chk_summary.log
run smoke_pc python3 tools/smoke_fx30.py $B pc
run smoke_touch python3 tools/smoke_fx30.py $B touch
run layer python3 tools/layer_audit.py $B
run tooltip python3 tools/tooltip_audit.py $B --quick
run ui python3 tools/ui_audit.py $B --quick
run resume python3 tools/resume_audit.py $B
run sw1 python3 tools/smoke_sw1.py BASE=$B
run t1 python3 tools/smoke_t1.py BASE=$B
run c1 env BASE=$B python3 tools/smoke_c1.py
echo finished >> out/fx30/chk_summary.log
