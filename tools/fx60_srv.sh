#!/bin/bash
# FX60 로컬 서버(포트 8356).  usage: bash tools/fx60_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/fx60.pid)" 2>/dev/null; rm -f /tmp/fx60.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_fx60 $W/out/fx60
BUILD_SHA=fx60 PORT=8356 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_fx60 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/fx60srv.log 2>&1 < /dev/null &
echo $! > /tmp/fx60.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8356/
