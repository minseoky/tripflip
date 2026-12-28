#!/bin/bash
# FX28 로컬 서버(포트 8301).  usage: bash tools/fx28_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/fx28.pid)" 2>/dev/null; rm -f /tmp/fx28.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_fx28 $W/out/fx28
BUILD_SHA=fx28 PORT=8301 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_fx28 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/fx28srv.log 2>&1 < /dev/null &
echo $! > /tmp/fx28.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8301/
