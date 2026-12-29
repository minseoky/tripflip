#!/bin/bash
# FX48 로컬 서버(포트 8325).  usage: bash tools/fx48_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/fx48.pid)" 2>/dev/null; rm -f /tmp/fx48.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_fx48 $W/out/fx48
BUILD_SHA=fx48 PORT=8325 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_fx48 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/fx48srv.log 2>&1 < /dev/null &
echo $! > /tmp/fx48.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8325/
