#!/bin/bash
# FX37 로컬 서버(포트 8313).  usage: bash tools/fx37_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/fx37.pid)" 2>/dev/null; rm -f /tmp/fx37.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_fx37 $W/out/fx37
BUILD_SHA=fx37 PORT=8313 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_fx37 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/fx37srv.log 2>&1 < /dev/null &
echo $! > /tmp/fx37.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8313/
