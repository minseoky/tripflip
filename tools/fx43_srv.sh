#!/bin/bash
# FX43 로컬 서버(포트 8320).  usage: bash tools/fx43_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/fx43.pid)" 2>/dev/null; rm -f /tmp/fx43.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_fx43 $W/out/fx43
BUILD_SHA=fx43 PORT=8320 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_fx43 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/fx43srv.log 2>&1 < /dev/null &
echo $! > /tmp/fx43.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8320/
