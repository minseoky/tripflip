#!/bin/bash
# UIQ7 로컬 서버(포트 8348).  usage: bash tools/uiq7_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/uiq7.pid)" 2>/dev/null; rm -f /tmp/uiq7.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_uiq7 $W/out/uiq7
BUILD_SHA=uiq7 PORT=8348 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_uiq7 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/uiq7srv.log 2>&1 < /dev/null &
echo $! > /tmp/uiq7.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8348/
