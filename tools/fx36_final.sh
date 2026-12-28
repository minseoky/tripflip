#!/bin/bash
# FX36 최종 검증 묶음(서버 8312). 결과 요약은 out/fx36/final.log
W=/home/agent/work/tripflip
cd $W
B=http://127.0.0.1:8312
D="docker run --rm --network host -v $W:/w -w /w lunch-pw:1"
for lv in ${1:-normal large}; do
  for m in pc touch; do
    echo "== screens $lv $m"
    bash tools/fx36_one.sh $lv $m --screens | cut -c1-240 | tail -4
  done
done
echo "== tooltip_audit"; timeout 900 $D python3 tools/tooltip_audit.py $B --quick 2>&1 | tail -6 | cut -c1-240
echo "== layer_audit"; timeout 900 $D python3 tools/layer_audit.py $B 2>&1 | tail -6 | cut -c1-240
echo "== ui_audit"; timeout 900 $D python3 tools/ui_audit.py $B --quick 2>&1 | tail -6 | cut -c1-240
echo "== smoke_sw1"; timeout 900 $D python3 tools/smoke_sw1.py BASE=$B 2>&1 | tail -6 | cut -c1-240
echo "== smoke_c1"; timeout 900 docker run --rm --network host -e BASE=$B -v $W:/w -w /w lunch-pw:1 python3 tools/smoke_c1.py 2>&1 | tail -6 | cut -c1-240
echo "== smoke_t1"; timeout 900 $D python3 tools/smoke_t1.py BASE=$B 2>&1 | tail -6 | cut -c1-240
echo "== done"
