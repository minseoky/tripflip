#!/bin/bash
# FX53 로컬 서버(포트 8336).  usage: bash tools/fx53_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/fx53.pid)" 2>/dev/null; rm -f /tmp/fx53.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_fx53 $W/out/fx53
BUILD_SHA=fx53 PORT=8336 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_fx53 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/fx53srv.log 2>&1 < /dev/null &
echo $! > /tmp/fx53.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8336/
