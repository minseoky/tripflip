#!/bin/bash
# FX38 로컬 서버(포트 8314).  usage: bash tools/fx38_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/fx38.pid)" 2>/dev/null; rm -f /tmp/fx38.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_fx38 $W/out/fx38
BUILD_SHA=fx38 PORT=8314 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_fx38 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/fx38srv.log 2>&1 < /dev/null &
echo $! > /tmp/fx38.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8314/
