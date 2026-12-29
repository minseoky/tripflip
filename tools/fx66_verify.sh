#!/bin/bash
# FX66 검증 묶음(서버 8361, tools/fx66_srv.sh start 먼저). 로그 out/fx66/verify/<이름>.log, 요약 out/fx66/verify/summary.txt
W=/home/agent/work/tripflip
cd $W
L=out/fx66/verify
mkdir -p $L
: > $L/summary.txt
B=http://localhost:8361
run() {
  name=$1; shift
  timeout 1700 docker run --rm --network host -e BASE=$B -e VP=pc -v $W:/w -w /w lunch-pw:1 python3 "$@" > $L/$name.log 2>&1
  echo "$name rc=$? $(tail -n 1 $L/$name.log | cut -c1-140)" >> $L/summary.txt
}
run codex_tip tools/codex_tip_audit.py $B
run tooltip_codex tools/tooltip_audit.py $B --only codex
run ui_codex tools/ui_audit.py $B --only codex
run layer tools/layer_audit.py $B
run c1 tools/smoke_c1.py
run t1 tools/smoke_t1.py
run sw1 tools/smoke_sw1.py
run fx41 tools/smoke_fx41.py $B
run fx45 tools/smoke_fx45.py $B
run resume tools/resume_audit.py $B
echo done >> $L/summary.txt
