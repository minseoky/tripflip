#!/bin/bash
# FX72 로컬 서버(포트 8368).  usage: bash tools/fx72_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/fx72.pid)" 2>/dev/null; rm -f /tmp/fx72.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_fx72 $W/out/fx72
BUILD_SHA=fx72 PORT=8368 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_fx72 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/fx72srv.log 2>&1 < /dev/null &
echo $! > /tmp/fx72.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8368/
