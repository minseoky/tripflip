#!/bin/bash
# FX30 로컬 서버(포트 8306).  usage: bash tools/fx30_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/fx30.pid)" 2>/dev/null; rm -f /tmp/fx30.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_fx30 $W/out/fx30
BUILD_SHA=fx30 PORT=8306 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_fx30 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/fx30srv.log 2>&1 < /dev/null &
echo $! > /tmp/fx30.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8306/
