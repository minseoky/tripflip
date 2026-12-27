#!/bin/bash
# FX18: tooltip_audit·ui_audit(v2 전투) 실행 — 위반(ok 가 아닌 줄)만 출력. bash tools/fx18_audit.sh
W=/home/agent/work/tripflip
cd $W
for T in tooltip_audit ui_audit; do
  echo "== $T"
  timeout 550 docker run --rm --network host -v $W:/w -w /w --user "$(id -u):$(id -g)" -e HOME=/tmp lunch-pw:1 python3 tools/$T.py http://localhost:8281 --only battle > /tmp/fx18_$T.log 2>&1
  echo "ok lines: $(grep -c '^ok' /tmp/fx18_$T.log)"
  grep -v '^ok' /tmp/fx18_$T.log | grep -v 'PermissionError\|Traceback\|File "\|json.dump\|\^\^\^\|main()' | head -8
done
