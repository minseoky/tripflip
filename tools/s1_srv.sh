#!/bin/bash
# S1 로컬 서버(포트 8271).  usage: bash tools/s1_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/s1.pid)" 2>/dev/null; rm -f /tmp/s1.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_s1 $W/out/s1
BUILD_SHA=s1 PORT=8271 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_s1 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/s1srv.log 2>&1 < /dev/null &
echo $! > /tmp/s1.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8271/
