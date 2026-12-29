#!/bin/bash
# FX56 로컬 서버(포트 8352).  usage: bash tools/fx56_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/fx56.pid)" 2>/dev/null; rm -f /tmp/fx56.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_fx56 $W/out/fx56
BUILD_SHA=fx56 PORT=8352 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_fx56 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/fx56srv.log 2>&1 < /dev/null &
echo $! > /tmp/fx56.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8352/
