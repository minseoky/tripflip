#!/bin/bash
# FX51 로컬 서버(포트 8328).  usage: bash tools/fx51_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/fx51.pid)" 2>/dev/null; rm -f /tmp/fx51.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_fx51 $W/out/fx51
BUILD_SHA=fx51 PORT=8328 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_fx51 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/fx51srv.log 2>&1 < /dev/null &
echo $! > /tmp/fx51.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8328/
