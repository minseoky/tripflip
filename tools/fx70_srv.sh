#!/bin/bash
# FX70 로컬 서버(포트 8365).  usage: bash tools/fx70_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/fx70.pid)" 2>/dev/null; rm -f /tmp/fx70.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_fx70 $W/out/fx70
BUILD_SHA=fx70 PORT=8365 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_fx70 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/fx70srv.log 2>&1 < /dev/null &
echo $! > /tmp/fx70.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8365/
