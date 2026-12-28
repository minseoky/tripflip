#!/bin/bash
# FX23 로컬 서버(포트 8287).  usage: bash tools/fx23_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/fx23.pid)" 2>/dev/null; rm -f /tmp/fx23.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_fx23
BUILD_SHA=fx23 PORT=8287 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_fx23 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/fx23srv.log 2>&1 < /dev/null &
echo $! > /tmp/fx23.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8287/
