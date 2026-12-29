#!/bin/bash
# CUR1: 스모크 묶음(포트 8333 서버가 떠 있어야 함). usage: bash tools/cur1_smokes.sh c1|t1|fx41|fx45|resume|ui
W=/home/agent/work/tripflip
cd $W
B=http://localhost:8333
R="docker run --rm --network host -v $W:/w -w /w lunch-pw:1"
case "$1" in
  c1) BASE=$B timeout 400 docker run --rm --network host -e BASE=$B -v $W:/w -w /w lunch-pw:1 python3 tools/smoke_c1.py ;;
  t1) timeout 400 $R python3 tools/smoke_t1.py BASE=$B ;;
  fx41) timeout 400 $R python3 tools/smoke_fx41.py $B pc ;;
  fx45) timeout 500 $R python3 tools/smoke_fx45.py $B pc ;;
  resume) timeout 400 $R python3 tools/resume_audit.py $B ;;
  ui) timeout 500 $R python3 tools/ui_audit.py $B ;;
esac
