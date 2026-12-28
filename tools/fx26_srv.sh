#!/bin/bash
# FX26 로컬 서버(포트 8292).  usage: bash tools/fx26_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/fx26.pid)" 2>/dev/null; rm -f /tmp/fx26.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_fx26 $W/out/fx26
BUILD_SHA=fx26 PORT=8292 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_fx26 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/fx26srv.log 2>&1 < /dev/null &
echo $! > /tmp/fx26.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8292/
