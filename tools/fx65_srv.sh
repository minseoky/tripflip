#!/bin/bash
# FX65 로컬 서버(포트 8360).  usage: bash tools/fx65_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/fx65.pid)" 2>/dev/null; rm -f /tmp/fx65.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_fx65 $W/out/fx65
BUILD_SHA=fx65 PORT=8360 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_fx65 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/fx65srv.log 2>&1 < /dev/null &
echo $! > /tmp/fx65.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8360/
