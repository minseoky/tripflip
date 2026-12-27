#!/bin/bash
# C1 로컬 서버(포트 8272).  usage: bash tools/c1_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/c1.pid)" 2>/dev/null; rm -f /tmp/c1.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_c1 $W/out/c1
BUILD_SHA=c1 PORT=8272 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_c1 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/c1srv.log 2>&1 < /dev/null &
echo $! > /tmp/c1.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8272/
