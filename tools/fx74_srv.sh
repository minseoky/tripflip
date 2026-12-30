#!/bin/bash
# FX74 로컬 서버(포트 8373).  usage: bash tools/fx74_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/fx74.pid)" 2>/dev/null; rm -f /tmp/fx74.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_fx74 $W/out/fx74
BUILD_SHA=fx74 PORT=8373 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_fx74 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/fx74srv.log 2>&1 < /dev/null &
echo $! > /tmp/fx74.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8373/
