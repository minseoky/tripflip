#!/bin/bash
# FX23: layer_audit·tooltip_audit·ui_audit (포트 8287) — 위반 줄만 출력.
W=/home/agent/work/tripflip
cd $W
for T in layer_audit tooltip_audit ui_audit; do
  echo "== $T"
  timeout 280 docker run --rm --network host -v $W:/w -w /w --user 1000:1000 -e HOME=/tmp lunch-pw:1 python3 tools/$T.py http://localhost:8287 > /tmp/fx23_$T.log 2>&1
  echo "ok lines: $(grep -c '^ok' /tmp/fx23_$T.log)"
  grep -v '^ok' /tmp/fx23_$T.log | grep -v 'PermissionError\|Traceback\|File "\|json.dump\|\^\^\^\|main()' | head -6
done
