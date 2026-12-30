#!/bin/bash
# FX71 로컬 서버(포트 8367).  usage: bash tools/fx71_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/fx71.pid)" 2>/dev/null; rm -f /tmp/fx71.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_fx71 $W/out/fx71
BUILD_SHA=fx71 PORT=8367 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_fx71 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/fx71srv.log 2>&1 < /dev/null &
echo $! > /tmp/fx71.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8367/
