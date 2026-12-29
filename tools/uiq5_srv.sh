#!/bin/bash
# UIQ5 로컬 서버(포트 8343).  usage: bash tools/uiq5_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/uiq5.pid)" 2>/dev/null; rm -f /tmp/uiq5.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_uiq5 $W/out/uiq5
BUILD_SHA=uiq5 PORT=8343 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_uiq5 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/uiq5srv.log 2>&1 < /dev/null &
echo $! > /tmp/uiq5.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8343/
