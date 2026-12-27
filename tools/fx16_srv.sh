#!/bin/bash
# FX16 로컬 서버(포트 8279).  usage: bash tools/fx16_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/fx16.pid)" 2>/dev/null; rm -f /tmp/fx16.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_fx16
BUILD_SHA=fx16 PORT=8279 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_fx16 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/fx16srv.log 2>&1 < /dev/null &
echo $! > /tmp/fx16.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8279/
