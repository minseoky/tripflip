#!/bin/bash
# ST4: 스모크·감사 묶음(서버 8378, 한 번에 하나씩 nice). 로그 out/st4/logs/<이름>.log, 요약 out/st4/logs/summary.txt
# usage: bash tools/st4_smokes.sh   (먼저 bash tools/st4_srv.sh start)
W=/home/agent/work/tripflip
cd $W
L=out/st4/logs
mkdir -p $L
: > $L/summary.txt
B=http://localhost:8378
D="docker run --rm --network host -e BASE=$B -v $W:/w -w /w lunch-pw:1 python3"
run() {
  name=$1; shift
  nice timeout 1500 $D "$@" > $L/$name.log 2>&1
  echo "$name rc=$? $(tail -n 1 $L/$name.log | cut -c1-140)" >> $L/summary.txt
}
run smoke_sw1 tools/smoke_sw1.py VP=all
run smoke_c1 tools/smoke_c1.py
run smoke_t1 tools/smoke_t1.py
run codex_tip_audit tools/codex_tip_audit.py $B
run ui_audit tools/ui_audit.py $B
run resume_audit tools/resume_audit.py $B
echo done >> $L/summary.txt
