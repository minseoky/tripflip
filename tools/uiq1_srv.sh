#!/bin/bash
# UIQ1 로컬 서버(포트 8345).  usage: bash tools/uiq1_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/uiq1.pid)" 2>/dev/null; rm -f /tmp/uiq1.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_uiq1 $W/out/uiq1
BUILD_SHA=uiq1 PORT=8345 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_uiq1 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/uiq1srv.log 2>&1 < /dev/null &
echo $! > /tmp/uiq1.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8345/
