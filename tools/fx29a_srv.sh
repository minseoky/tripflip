#!/bin/bash
# FX29a 로컬 서버(포트 8302).  usage: bash tools/fx29a_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/fx29a.pid)" 2>/dev/null; rm -f /tmp/fx29a.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_fx29a $W/out/fx29a
BUILD_SHA=fx29a PORT=8302 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_fx29a DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/fx29asrv.log 2>&1 < /dev/null &
echo $! > /tmp/fx29a.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8302/
