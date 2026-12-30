#!/bin/bash
# SLOP3 로컬 서버(포트 8370).  usage: bash tools/slop3/srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/slop3.pid)" 2>/dev/null; rm -f /tmp/slop3.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_slop3 $W/out/slop3
BUILD_SHA=slop3 PORT=8370 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_slop3 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/slop3srv.log 2>&1 < /dev/null &
echo $! > /tmp/slop3.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8370/
