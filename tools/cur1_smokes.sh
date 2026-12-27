#!/bin/bash
# CUR1: 스모크 5종(k2·k6·k11·k12·c1)을 8273 서버로 돌려 요약만 남긴다.
cd /home/agent/work/tripflip
for s in k2 k6 k11 k12 c1; do
  docker run --rm --network host -v /home/agent/work/tripflip:/w -w /w -e BASE=http://localhost:8273 lunch-pw:1 python3 tools/smoke_$s.py > out/cur1_smoke_$s.log 2>&1
  echo "$s exit=$? fails=$(grep -ci fail out/cur1_smoke_$s.log)"
done
