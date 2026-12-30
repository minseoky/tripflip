#!/bin/bash
# START1 로컬 서버(포트 8375).  usage: bash tools/start1_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/start1.pid)" 2>/dev/null; rm -f /tmp/start1.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_start1 $W/out/start1
BUILD_SHA=start1 PORT=8375 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_start1 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/start1srv.log 2>&1 < /dev/null &
echo $! > /tmp/start1.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8375/
