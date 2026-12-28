#!/bin/bash
# FX25 로컬 서버(포트 8291).  usage: bash tools/fx25_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/fx25.pid)" 2>/dev/null; rm -f /tmp/fx25.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_fx25 $W/out/fx25
BUILD_SHA=fx25 PORT=8291 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_fx25 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/fx25srv.log 2>&1 < /dev/null &
echo $! > /tmp/fx25.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8291/
