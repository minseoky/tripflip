#!/bin/bash
# SW1 로컬 서버(포트 8278).  usage: bash tools/sw1_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/sw1.pid)" 2>/dev/null; rm -f /tmp/sw1.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_sw1
BUILD_SHA=sw1smoke PORT=8278 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_sw1 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/sw1srv.log 2>&1 < /dev/null &
echo $! > /tmp/sw1.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8278/
