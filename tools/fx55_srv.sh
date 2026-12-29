#!/bin/bash
# FX55 로컬 서버(포트 8351).  usage: bash tools/fx55_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/fx55.pid)" 2>/dev/null; rm -f /tmp/fx55.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_fx55 $W/out/fx55
BUILD_SHA=fx55 PORT=8351 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_fx55 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/fx55srv.log 2>&1 < /dev/null &
echo $! > /tmp/fx55.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8351/
