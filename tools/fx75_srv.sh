#!/bin/bash
# FX75 로컬 서버(포트 8380).  usage: bash tools/fx75_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/fx75.pid)" 2>/dev/null; rm -f /tmp/fx75.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_fx75 $W/out/fx75
BUILD_SHA=fx75 PORT=8380 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_fx75 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/fx75srv.log 2>&1 < /dev/null &
echo $! > /tmp/fx75.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8380/
