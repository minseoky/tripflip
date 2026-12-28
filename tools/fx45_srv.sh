#!/bin/bash
# FX45 로컬 서버(포트 8322).  usage: bash tools/fx45_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/fx45.pid)" 2>/dev/null; rm -f /tmp/fx45.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_fx45 $W/out/fx45
BUILD_SHA=fx45 PORT=8322 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_fx45 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/fx45srv.log 2>&1 < /dev/null &
echo $! > /tmp/fx45.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8322/
