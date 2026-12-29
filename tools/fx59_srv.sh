#!/bin/bash
# FX59 로컬 서버(포트 8355).  usage: bash tools/fx59_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/fx59.pid)" 2>/dev/null; rm -f /tmp/fx59.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_fx59 $W/out/fx59
BUILD_SHA=fx59 PORT=8355 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_fx59 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/fx59srv.log 2>&1 < /dev/null &
echo $! > /tmp/fx59.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8355/
