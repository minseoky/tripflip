#!/bin/bash
# FX36: 툴팁 글자 크기(보통/크게) × PC/터치로 FX34 겹침·화면 이탈 감사를 돌린다. 서버: bash tools/fx36_srv.sh start (8312)
# usage: bash tools/fx36_audits.sh [--screens]   결과 요약은 표준출력, 전체는 out/fx36/one_<크기>_<모드>.log
W=/home/agent/work/tripflip
cd $W
for lv in normal large; do
  for m in pc touch; do
    echo "== $lv $m $*"
    bash tools/fx36_one.sh $lv $m "$@" | cut -c1-200 | tail -12
  done
done
