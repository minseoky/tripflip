#!/bin/bash
# CUR1 로컬 서버(포트 8333).  usage: bash tools/cur1_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/cur1.pid)" 2>/dev/null; rm -f /tmp/cur1.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_cur1 $W/out/cur1
BUILD_SHA=cur1 PORT=8333 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_cur1 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/cur1srv.log 2>&1 < /dev/null &
echo $! > /tmp/cur1.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8333/
