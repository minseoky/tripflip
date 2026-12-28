#!/bin/bash
# FX36: before(legacy)/after(normal·large) 캡처 일괄. 서버 8312 필요. usage: bash tools/fx36_shots.sh [pc|touch ...]
W=/home/agent/work/tripflip
cd $W
modes=${@:-pc touch}
for m in $modes; do
  for lv in legacy normal large; do
    timeout 280 docker run --rm --network host -e TIPSIZE=$lv -v $W:/w -w /w lunch-pw:1 python3 tools/fx36_shots.py http://127.0.0.1:8312 $m 2>&1 | grep -E "^(ERR|no target|Traceback)"
  done
done
ls out/fx36/shots | wc -l
