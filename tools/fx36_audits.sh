#!/bin/bash
# FX36: 툴팁 글자 크기(보통/크게) × PC/터치로 FX34 겹침·화면 이탈 감사를 돌린다. 서버: bash tools/fx36_srv.sh start (8312)
# usage: bash tools/fx36_audits.sh [--screens]
W=/home/agent/work/tripflip
cd $W
for lv in normal large; do
  for m in pc touch; do
    echo "== $lv $m $*"
    timeout 1500 docker run --rm --network host -e TIPSIZE=$lv -v $W:/w -w /w lunch-pw:1 python3 tools/smoke_fx34.py http://127.0.0.1:8312 $m --tag fx36_$lv "$@" 2>&1 | grep -E "^(FAIL|FAILS|LUMP|errors|--|PASS)" | tail -25
  done
done
