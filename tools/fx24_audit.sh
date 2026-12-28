#!/bin/bash
# FX24: layer_audit·tooltip_audit·ui_audit·smoke_sw1·smoke_c1 (포트 8289) — 위반 줄만 출력. 로그는 out/fx24_logs/.
W=/home/agent/work/tripflip
cd $W
L=out/fx24_logs
mkdir -p $L
for T in layer_audit tooltip_audit ui_audit; do
  echo "== $T"
  timeout 280 docker run --rm --network host -v $W:/w -w /w --user 1000:1000 -e HOME=/tmp lunch-pw:1 python3 tools/$T.py http://localhost:8289 > $L/$T.log 2>&1
  echo "ok lines: $(grep -c '^ok' $L/$T.log)"
  grep -v '^ok' $L/$T.log | grep -v 'PermissionError\|Traceback\|File "\|json.dump\|\^\^\^\|main()' | head -8
done
for T in smoke_sw1 smoke_c1; do
  echo "== $T"
  timeout 280 docker run --rm --network host -v $W:/w -w /w --user 1000:1000 -e HOME=/tmp -e BASE=http://localhost:8289 lunch-pw:1 python3 tools/$T.py BASE=http://localhost:8289 > $L/$T.log 2>&1
  echo "exit $?"
  tail -4 $L/$T.log
done
