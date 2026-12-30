#!/bin/bash
# FX77 로컬 서버(포트 8382).  usage: bash tools/fx77_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/fx77.pid)" 2>/dev/null; rm -f /tmp/fx77.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_fx77 $W/out/fx77
BUILD_SHA=fx77 PORT=8382 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_fx77 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/fx77srv.log 2>&1 < /dev/null &
echo $! > /tmp/fx77.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8382/
