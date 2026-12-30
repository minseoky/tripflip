#!/bin/bash
# SLOP4 로컬 서버(포트 8372).  usage: bash tools/slop4/srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/slop4.pid)" 2>/dev/null; rm -f /tmp/slop4.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_slop4 $W/out/slop4
BUILD_SHA=slop4 PORT=8372 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_slop4 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/slop4srv.log 2>&1 < /dev/null &
echo $! > /tmp/slop4.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8372/
