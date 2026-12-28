#!/bin/bash
# D4 로컬 서버(포트 8288).  usage: bash tools/d4_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/d4.pid)" 2>/dev/null; rm -f /tmp/d4.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_d4
BUILD_SHA=d4 PORT=8288 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_d4 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/d4srv.log 2>&1 < /dev/null &
echo $! > /tmp/d4.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8288/
