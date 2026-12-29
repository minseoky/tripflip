#!/bin/bash
# FX63 로컬 서버(포트 8359).  usage: bash tools/fx63_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/fx63.pid)" 2>/dev/null; rm -f /tmp/fx63.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_fx63 $W/out/fx63
BUILD_SHA=fx63 PORT=8359 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_fx63 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/fx63srv.log 2>&1 < /dev/null &
echo $! > /tmp/fx63.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8359/
