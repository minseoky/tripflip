#!/bin/bash
# DP1: 스모크·감사 묶음(서버 8377, 한 번에 하나씩 nice). 로그 out/dp1/logs/<이름>.log, 요약 out/dp1/logs/summary.txt
# usage: bash tools/dp1_smokes.sh   (먼저 bash tools/dp1_srv.sh start)
W=/home/agent/work/tripflip
cd $W
L=out/dp1/logs
mkdir -p $L
: > $L/summary.txt
B=http://localhost:8377
D="docker run --rm --network host -e BASE=$B -v $W:/w -w /w lunch-pw:1 python3"
run() {
  name=$1; shift
  nice timeout 1500 $D "$@" > $L/$name.log 2>&1
  echo "$name rc=$? $(tail -n 1 $L/$name.log | cut -c1-140)" >> $L/summary.txt
}
run smoke_sw1 tools/smoke_sw1.py VP=all
run smoke_c1 tools/smoke_c1.py
run smoke_t1 tools/smoke_t1.py
run smoke_fx41 tools/smoke_fx41.py $B
run ui_audit tools/ui_audit.py $B
run tooltip_audit tools/tooltip_audit.py $B --quick
run layer_audit tools/layer_audit.py $B
run resume_audit tools/resume_audit.py $B
run codex_tip_audit tools/codex_tip_audit.py $B
echo done >> $L/summary.txt
