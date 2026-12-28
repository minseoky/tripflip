#!/bin/bash
# TXT3 로컬 서버(포트 8293).  usage: bash tools/txt3_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/txt3.pid)" 2>/dev/null; rm -f /tmp/txt3.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_txt3 $W/out/txt3
BUILD_SHA=txt3 PORT=8293 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_txt3 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/txt3srv.log 2>&1 < /dev/null &
echo $! > /tmp/txt3.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8293/
