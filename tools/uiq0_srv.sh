#!/bin/bash
# UIQ0 로컬 서버(포트 8340).  usage: bash tools/uiq0_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/uiq0.pid)" 2>/dev/null; rm -f /tmp/uiq0.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_uiq0 $W/out/uiq0
BUILD_SHA=uiq0 PORT=8340 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_uiq0 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/uiq0srv.log 2>&1 < /dev/null &
echo $! > /tmp/uiq0.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8340/
