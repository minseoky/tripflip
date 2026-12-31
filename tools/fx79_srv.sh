#!/bin/bash
# FX79 로컬 서버(포트 8384).  usage: bash tools/fx79_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/fx79.pid)" 2>/dev/null; rm -f /tmp/fx79.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_fx79 $W/out/fx79
BUILD_SHA=fx79 PORT=8384 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_fx79 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/fx79srv.log 2>&1 < /dev/null &
echo $! > /tmp/fx79.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8384/
