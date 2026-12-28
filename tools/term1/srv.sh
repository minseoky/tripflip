#!/bin/bash
# TERM1 로컬 서버(포트 8312).  usage: bash tools/term1/srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/term1.pid)" 2>/dev/null; rm -f /tmp/term1.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_term1 $W/out/term1
BUILD_SHA=term1 PORT=8312 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_term1 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/term1srv.log 2>&1 < /dev/null &
echo $! > /tmp/term1.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8312/
