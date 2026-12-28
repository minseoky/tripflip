#!/bin/bash
# D2 로컬 서버(포트 8291).  usage: bash tools/d2_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/d2.pid)" 2>/dev/null; rm -f /tmp/d2.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_d2
BUILD_SHA=d2 PORT=8291 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_d2 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/d2srv.log 2>&1 < /dev/null &
echo $! > /tmp/d2.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8291/
