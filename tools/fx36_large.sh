#!/bin/bash
# FX36: 크게 × (PC·터치) 전투 겹침 감사만. 서버 8312.
cd /home/agent/work/tripflip
for m in pc touch; do
  echo "== large $m"
  bash tools/fx36_one.sh large $m | cut -c1-260 | tail -5
done
echo "== done"
