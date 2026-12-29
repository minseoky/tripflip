#!/bin/bash
# FX52 로컬 서버(포트 8335).  usage: bash tools/fx52_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/fx52.pid)" 2>/dev/null; rm -f /tmp/fx52.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_fx52 $W/out/fx52
BUILD_SHA=fx52 PORT=8335 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_fx52 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/fx52srv.log 2>&1 < /dev/null &
echo $! > /tmp/fx52.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8335/
