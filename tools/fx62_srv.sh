#!/bin/bash
# FX62 로컬 서버(포트 8358).  usage: bash tools/fx62_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/fx62.pid)" 2>/dev/null; rm -f /tmp/fx62.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_fx62 $W/out/fx62
BUILD_SHA=fx62 PORT=8358 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_fx62 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/fx62srv.log 2>&1 < /dev/null &
echo $! > /tmp/fx62.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8358/
