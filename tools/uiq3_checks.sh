#!/bin/bash
# UIQ3 검증 묶음(서버 8343/8342 중 컨테이너가 닿는 쪽을 BASE 로).  usage: bash tools/uiq3_checks.sh http://127.0.0.1:8343
# 로그 out/uiq3/logs/<이름>.txt, 요약 out/uiq3/logs/summary.txt
W=/home/agent/work/tripflip
B=${1:-http://127.0.0.1:8343}
cd $W
L=out/uiq3/logs
mkdir -p $L
: > $L/summary.txt
run() {
  name=$1; shift
  script=$1; shift
  timeout 1100 docker run --rm --network host -e BASE=$B -v $W:/w -w /w lunch-pw:1 python3 tools/$script "$@" > $L/$name.txt 2>&1
  echo "$name rc=$? $(tail -n 1 $L/$name.txt | cut -c1-140)" >> $L/summary.txt
}
run fx25 smoke_fx25.py pc tier,kill,boss,elite
run c1 smoke_c1.py
run t1 smoke_t1.py BASE=$B
run fx41 smoke_fx41.py $B pc
run layer layer_audit.py $B
run tooltip tooltip_audit.py $B --quick
run ui ui_audit.py $B --quick
run resume resume_audit.py $B
run sw1 smoke_sw1.py VP=all
