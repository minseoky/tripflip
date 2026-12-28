#!/bin/bash
# FX36: FX34 스모크 한 조합. usage: bash tools/fx36_one.sh <normal|large> <pc|touch> [smoke_fx34 옵션...]  (전체 출력은 out/fx36/one_<lv>_<mode>.log)
W=/home/agent/work/tripflip
cd $W
lv=$1; m=$2; shift 2
timeout 580 docker run --rm --network host -e TIPSIZE=$lv -v $W:/w -w /w lunch-pw:1 python3 tools/smoke_fx34.py http://127.0.0.1:8312 $m --tag fx36_$lv "$@" > out/fx36/one_${lv}_${m}.log 2>&1
grep -E "^(FAIL|FAILS|LUMP|errors)" out/fx36/one_${lv}_${m}.log
