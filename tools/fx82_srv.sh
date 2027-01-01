#!/bin/bash
# FX82 로컬 서버(포트 8391).  usage: bash tools/fx82_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/fx82.pid)" 2>/dev/null; rm -f /tmp/fx82.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_fx82 $W/out/fx82
BUILD_SHA=fx82 PORT=8391 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_fx82 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/fx82srv.log 2>&1 < /dev/null &
echo $! > /tmp/fx82.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8391/
