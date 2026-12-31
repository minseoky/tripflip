#!/bin/bash
# CHAR2 로컬 서버(포트 8385).  usage: bash tools/char2/srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/char2.pid)" 2>/dev/null; rm -f /tmp/char2.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_char2
BUILD_SHA=char2 PORT=8385 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_char2 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/char2srv.log 2>&1 < /dev/null &
echo $! > /tmp/char2.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8385/
