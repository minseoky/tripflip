#!/bin/bash
# FX29b: 툴팁 감사를 전투 밖 화면만 PC·터치로(서버 8303 필요). 결과: out/fx29b/tip_<키>.log
W=/home/agent/work/tripflip
cd $W
for k in shop rest map reward species; do
  docker run --rm --network host -v $W:/w -w /w lunch-pw:1 python3 tools/tooltip_audit.py http://localhost:8303 --only $k --res 1280x720,844x390 > out/fx29b/tip_$k.log 2>&1
  echo "$k: $(tail -1 out/fx29b/tip_$k.log)"
done
