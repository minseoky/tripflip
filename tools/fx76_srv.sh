#!/bin/bash
# FX76 로컬 서버(포트 8381).  usage: bash tools/fx76_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/fx76.pid)" 2>/dev/null; rm -f /tmp/fx76.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_fx76 $W/out/fx76
BUILD_SHA=fx76 PORT=8381 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_fx76 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/fx76srv.log 2>&1 < /dev/null &
echo $! > /tmp/fx76.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8381/
