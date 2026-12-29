#!/bin/bash
# DIFF1 검증 묶음(서버 8349).  usage: bash tools/diff1_checks.sh [BASE]   로그 out/diff1/logs/<이름>.txt, 요약 out/diff1/logs/summary.txt
W=/home/agent/work/tripflip
B=${1:-http://127.0.0.1:8349}
cd $W
L=out/diff1/logs
mkdir -p $L
: > $L/summary.txt
run() {
  name=$1; shift
  script=$1; shift
  timeout 1100 docker run --rm --network host -e BASE=$B -v $W:/w -w /w lunch-pw:1 python3 tools/$script "$@" > $L/$name.txt 2>&1
  echo "$name rc=$? $(tail -n 1 $L/$name.txt | cut -c1-140)" >> $L/summary.txt
}
run c1 smoke_c1.py
run fx41 smoke_fx41.py $B pc
run layer layer_audit.py $B
run tooltip tooltip_audit.py $B --quick
run ui ui_audit.py $B --quick
run t1 smoke_t1.py BASE=$B
run resume resume_audit.py $B
run sw1 smoke_sw1.py VP=all
echo finished >> $L/summary.txt
