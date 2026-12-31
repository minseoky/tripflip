#!/bin/bash
# FX80b 로컬 서버(포트 8387).  usage: bash tools/fx80_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/fx80.pid)" 2>/dev/null; rm -f /tmp/fx80.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_fx80 $W/out/fx80
BUILD_SHA=fx80 PORT=8387 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_fx80 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/fx80srv.log 2>&1 < /dev/null &
echo $! > /tmp/fx80.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8387/
