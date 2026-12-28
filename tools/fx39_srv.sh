#!/bin/bash
# FX39 로컬 서버(포트 8315).  usage: bash tools/fx39_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/fx39.pid)" 2>/dev/null; rm -f /tmp/fx39.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_fx39 $W/out/fx39
BUILD_SHA=fx39 PORT=8315 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_fx39 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/fx39srv.log 2>&1 < /dev/null &
echo $! > /tmp/fx39.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8315/
