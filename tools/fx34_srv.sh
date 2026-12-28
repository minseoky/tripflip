#!/bin/bash
# FX34 로컬 서버(포트 8310).  usage: bash tools/fx34_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/fx34.pid)" 2>/dev/null; rm -f /tmp/fx34.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_fx34 $W/out/fx34
BUILD_SHA=fx34 PORT=8310 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_fx34 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/fx34srv.log 2>&1 < /dev/null &
echo $! > /tmp/fx34.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8310/
