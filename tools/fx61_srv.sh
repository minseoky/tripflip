#!/bin/bash
# FX61 로컬 서버(포트 8357).  usage: bash tools/fx61_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/fx61.pid)" 2>/dev/null; rm -f /tmp/fx61.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_fx61 $W/out/fx61
BUILD_SHA=fx61 PORT=8357 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_fx61 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/fx61srv.log 2>&1 < /dev/null &
echo $! > /tmp/fx61.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8357/
