#!/bin/bash
# RS1 로컬 서버(포트 8331).  usage: bash tools/rs1_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/rs1.pid)" 2>/dev/null; rm -f /tmp/rs1.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_rs1 $W/out/rs1
BUILD_SHA=rs1 PORT=8331 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_rs1 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/rs1srv.log 2>&1 < /dev/null &
echo $! > /tmp/rs1.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8331/
