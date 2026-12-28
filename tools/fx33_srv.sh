#!/bin/bash
# FX33 로컬 서버(포트 8309).  usage: bash tools/fx33_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/fx33.pid)" 2>/dev/null; rm -f /tmp/fx33.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_fx33 $W/out/fx33
BUILD_SHA=fx33 PORT=8309 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_fx33 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/fx33srv.log 2>&1 < /dev/null &
echo $! > /tmp/fx33.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8309/
