#!/bin/bash
# FX19: tooltip_audit·ui_audit(전투) 실행(포트 8282) — 위반 줄만 출력.
W=/home/agent/work/tripflip
cd $W
for T in tooltip_audit ui_audit; do
  echo "== $T"
  timeout 280 docker run --rm --network host -v $W:/w -w /w --user 1000:1000 -e HOME=/tmp lunch-pw:1 python3 tools/$T.py http://localhost:8282 --only battle > /tmp/fx19_$T.log 2>&1
  echo "ok lines: $(grep -c '^ok' /tmp/fx19_$T.log)"
  grep -v '^ok' /tmp/fx19_$T.log | grep -v 'PermissionError\|Traceback\|File "\|json.dump\|\^\^\^\|main()' | head -8
done
