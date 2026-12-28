#!/bin/bash
# FX29b 검수 묶음(서버 8303 필요: bash tools/fx29b_srv.sh start). 각 로그는 out/fx29b/chk_*.log.
W=/home/agent/work/tripflip
B=http://localhost:8303
D="docker run --rm --network host -v $W:/w -w /w lunch-pw:1"
cd $W
mkdir -p out/fx29b
run() { name=$1; shift; timeout 560 nice $D "$@" > out/fx29b/chk_$name.log 2>&1; echo "$name exit $?" >> out/fx29b/chk_summary.log; }
: > out/fx29b/chk_summary.log
run layer python3 tools/layer_audit.py $B
run tooltip python3 tools/tooltip_audit.py $B --quick
run ui python3 tools/ui_audit.py $B --quick
run resume python3 tools/resume_audit.py $B
run sw1 python3 tools/smoke_sw1.py BASE=$B
run t1 python3 tools/smoke_t1.py BASE=$B
run c1 env BASE=$B python3 tools/smoke_c1.py
echo finished >> out/fx29b/chk_summary.log
