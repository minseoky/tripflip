#!/bin/bash
# FX78 로컬 서버(포트 8383).  usage: bash tools/fx78_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/fx78.pid)" 2>/dev/null; rm -f /tmp/fx78.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_fx78 $W/out/fx78
BUILD_SHA=fx78 PORT=8383 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_fx78 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/fx78srv.log 2>&1 < /dev/null &
echo $! > /tmp/fx78.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8383/
