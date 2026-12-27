#!/bin/bash
# FX18 로컬 서버(포트 8281).  usage: bash tools/fx18_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/fx18.pid)" 2>/dev/null; rm -f /tmp/fx18.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_fx18 $W/out/fx18
BUILD_SHA=fx18 PORT=8281 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_fx18 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/fx18srv.log 2>&1 < /dev/null &
echo $! > /tmp/fx18.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8281/
