#!/bin/bash
# FX13 로컬 서버(포트 8263).  usage: bash tools/fx13_srv.sh start|stop
# 저장소는 repo 안(out/qa_store_fx13) — smoke_k9 가 diag.ndjson 을 직접 읽으므로 컨테이너에서도 보여야 한다.
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/fx13.pid)" 2>/dev/null; rm -f /tmp/fx13.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_fx13
BUILD_SHA=k9smoke PORT=8263 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_fx13 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/fx13srv.log 2>&1 < /dev/null &
echo $! > /tmp/fx13.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8263/
