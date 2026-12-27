#!/bin/bash
# FX16 검사 묶음(서버 8279 가 떠 있어야 한다). 로그 out/fx16/log_<이름>.txt, 요약 out/fx16/summary.txt
# usage: bash tools/fx16_checks.sh [smoke|audit|all]
W=/home/agent/work/tripflip
cd $W
L=out/fx16
mkdir -p $L
B=http://localhost:8279
M=${1:-all}
D="docker run --rm --network host -e BASE=$B -v $W:/w -w /w lunch-pw:1 python3"
: > $L/summary.txt
run() {
  name=$1; shift
  timeout 1500 $D "$@" > $L/log_$name.txt 2>&1
  echo "$name rc=$? $(tail -n 1 $L/log_$name.txt | cut -c1-140)" >> $L/summary.txt
}
if [ "$M" = smoke ] || [ "$M" = all ]; then
  run smoke_sw1 tools/smoke_sw1.py BASE=$B VP=pc
  run smoke_t1 tools/smoke_t1.py
  run smoke_c1 tools/smoke_c1.py
fi
if [ "$M" = audit ] || [ "$M" = all ]; then
  run ui_audit tools/ui_audit.py $B --quick
  run tooltip_audit tools/tooltip_audit.py $B --quick
  run resume_audit tools/resume_audit.py $B
fi
echo done >> $L/summary.txt
