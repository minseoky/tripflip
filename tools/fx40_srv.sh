#!/bin/bash
# FX40 로컬 서버(포트 8317).  usage: bash tools/fx40_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/fx40.pid)" 2>/dev/null; rm -f /tmp/fx40.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_fx40 $W/out/fx40
BUILD_SHA=fx40 PORT=8317 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_fx40 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/fx40srv.log 2>&1 < /dev/null &
echo $! > /tmp/fx40.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8317/
