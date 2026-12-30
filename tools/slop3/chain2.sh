#!/bin/bash
# 감사 4종 재실행(BASE 를 인자로 넘겨야 한다). 결과: out/slop3/chain2.log
W=/home/agent/work/tripflip
cd $W
: > out/slop3/chain2.log
for t in ui_audit tooltip_audit layer_audit resume_audit; do
  bash tools/slop3/run.sh $t $t.py http://localhost:8370 > /tmp/slop3_step2.txt 2>&1
  echo "$t: $(head -1 /tmp/slop3_step2.txt) | $(tail -2 out/slop3/$t.log | tr '\n' ' ')" >> out/slop3/chain2.log
done
echo DONE >> out/slop3/chain2.log
