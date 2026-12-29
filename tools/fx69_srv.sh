#!/bin/bash
# FX69 로컬 서버(포트 8364).  usage: bash tools/fx69_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/fx69.pid)" 2>/dev/null; rm -f /tmp/fx69.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_fx69 $W/out/fx69
BUILD_SHA=fx69 PORT=8364 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_fx69 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/fx69srv.log 2>&1 < /dev/null &
echo $! > /tmp/fx69.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8364/
