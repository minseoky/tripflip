#!/bin/bash
# FX32 로컬 서버(포트 8308).  usage: bash tools/fx32_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/fx32.pid)" 2>/dev/null; rm -f /tmp/fx32.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_fx32 $W/out/fx32
BUILD_SHA=fx32 PORT=8308 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_fx32 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/fx32srv.log 2>&1 < /dev/null &
echo $! > /tmp/fx32.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8308/
