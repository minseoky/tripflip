#!/bin/bash
# FX68 로컬 서버(포트 8363).  usage: bash tools/fx68_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/fx68.pid)" 2>/dev/null; rm -f /tmp/fx68.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_fx68 $W/out/fx68
BUILD_SHA=fx68 PORT=8363 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_fx68 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/fx68srv.log 2>&1 < /dev/null &
echo $! > /tmp/fx68.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8363/
