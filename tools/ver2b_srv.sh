#!/bin/bash
# VER2b 로컬 서버(포트 8379).  usage: bash tools/ver2b_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/ver2b.pid)" 2>/dev/null; rm -f /tmp/ver2b.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_ver2b $W/out/ver2b
BUILD_SHA=ver2b PORT=8379 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_ver2b DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/ver2bsrv.log 2>&1 < /dev/null &
echo $! > /tmp/ver2b.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8379/
