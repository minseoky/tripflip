#!/bin/bash
# UIQ4 로컬 서버(포트 8346).  usage: bash tools/uiq4_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/uiq4.pid)" 2>/dev/null; rm -f /tmp/uiq4.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_uiq4 $W/out/uiq4
BUILD_SHA=uiq4 PORT=8346 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_uiq4 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/uiq4srv.log 2>&1 < /dev/null &
echo $! > /tmp/uiq4.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8346/
