#!/bin/bash
# T1 로컬 서버(포트 8275).  usage: bash tools/t1_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/t1.pid)" 2>/dev/null; rm -f /tmp/t1.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_t1 $W/out/t1
BUILD_SHA=t1 PORT=8275 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_t1 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/t1srv.log 2>&1 < /dev/null &
echo $! > /tmp/t1.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8275/
