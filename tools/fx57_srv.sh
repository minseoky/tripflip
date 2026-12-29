#!/bin/bash
# FX57 로컬 서버(포트 8353).  usage: bash tools/fx57_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/fx57.pid)" 2>/dev/null; rm -f /tmp/fx57.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_fx57 $W/out/fx57
BUILD_SHA=fx57 PORT=8353 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_fx57 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/fx57srv.log 2>&1 < /dev/null &
echo $! > /tmp/fx57.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8353/
