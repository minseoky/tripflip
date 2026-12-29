#!/bin/bash
# FX58 로컬 서버(포트 8354).  usage: bash tools/fx58_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/fx58.pid)" 2>/dev/null; rm -f /tmp/fx58.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_fx58 $W/out/fx58
BUILD_SHA=fx58 PORT=8354 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_fx58 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/fx58srv.log 2>&1 < /dev/null &
echo $! > /tmp/fx58.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8354/
