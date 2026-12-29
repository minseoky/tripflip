#!/bin/bash
# FX66 로컬 서버(포트 8361).  usage: bash tools/fx66_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/fx66.pid)" 2>/dev/null; rm -f /tmp/fx66.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_fx66 $W/out/fx66
BUILD_SHA=fx66 PORT=8361 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_fx66 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/fx66srv.log 2>&1 < /dev/null &
echo $! > /tmp/fx66.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8361/
