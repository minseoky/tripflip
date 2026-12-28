#!/bin/bash
# D4: 감사·스모크 묶음이 끝날 때까지 기다렸다가 요약을 출력한다.
cd /home/agent/work/tripflip
until [ -f out/d4_logs/summary.txt ] && grep -q "^done" out/d4_logs/summary.txt; do sleep 20; done
cat out/d4_logs/summary.txt
for f in ui tip layer resume; do
  echo "== audit_$f"
  grep -v "^ok" out/d4/audit_$f.log | tail -8
done
