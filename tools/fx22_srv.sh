#!/bin/bash
# FX22 로컬 서버(포트 8285).  usage: bash tools/fx22_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/fx22.pid)" 2>/dev/null; rm -f /tmp/fx22.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_fx22 $W/out/fx22
BUILD_SHA=fx22 PORT=8285 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_fx22 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/fx22srv.log 2>&1 < /dev/null &
echo $! > /tmp/fx22.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8285/
