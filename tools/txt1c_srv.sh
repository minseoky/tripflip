#!/bin/bash
# TXT1c 로컬 서버(포트 8290).  usage: bash tools/txt1c_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/txt1c.pid)" 2>/dev/null; rm -f /tmp/txt1c.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_txt1c $W/out/txt1c
BUILD_SHA=txt1c PORT=8290 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_txt1c DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/txt1csrv.log 2>&1 < /dev/null &
echo $! > /tmp/txt1c.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8290/
