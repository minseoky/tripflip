#!/bin/bash
# FX21: tooltip_audit·ui_audit(전투 + 상점·보상·도감 등 --only 인자) 실행(포트 8284) — 위반 줄만 출력. usage: bash tools/fx21_audit.sh [only]
W=/home/agent/work/tripflip
ONLY=${1:-battle}
cd $W
for T in tooltip_audit ui_audit; do
  echo "== $T ($ONLY)"
  timeout 290 docker run --rm --network host -v $W:/w -w /w --user 1000:1000 -e HOME=/tmp lunch-pw:1 python3 tools/$T.py http://localhost:8284 --only $ONLY > /tmp/fx21_$T.log 2>&1
  echo "ok lines: $(grep -c '^ok' /tmp/fx21_$T.log)"
  grep -v '^ok' /tmp/fx21_$T.log | grep -v 'PermissionError\|Traceback\|File "\|json.dump\|\^\^\^\|main()' | head -8
done
