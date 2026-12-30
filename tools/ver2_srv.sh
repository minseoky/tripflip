#!/bin/bash
# VER2 로컬 서버(포트 8369).  usage: bash tools/ver2_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/ver2.pid)" 2>/dev/null; rm -f /tmp/ver2.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_ver2 $W/out/ver2
BUILD_SHA=ver2 PORT=8369 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_ver2 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/ver2srv.log 2>&1 < /dev/null &
echo $! > /tmp/ver2.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8369/
