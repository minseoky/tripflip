#!/bin/bash
# FX44 로컬 서버(포트 8321).  usage: bash tools/fx44_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/fx44.pid)" 2>/dev/null; rm -f /tmp/fx44.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_fx44 $W/out/fx44
BUILD_SHA=fx44 PORT=8321 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_fx44 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/fx44srv.log 2>&1 < /dev/null &
echo $! > /tmp/fx44.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8321/
