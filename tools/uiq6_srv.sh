#!/bin/bash
# UIQ6 로컬 서버(포트 8344).  usage: bash tools/uiq6_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/uiq6.pid)" 2>/dev/null; rm -f /tmp/uiq6.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_uiq6 $W/out/uiq6
BUILD_SHA=uiq6 PORT=8344 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_uiq6 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/uiq6srv.log 2>&1 < /dev/null &
echo $! > /tmp/uiq6.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8344/
