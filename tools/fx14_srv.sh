#!/bin/bash
# FX14 로컬 서버(포트 8274).  usage: bash tools/fx14_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/fx14.pid)" 2>/dev/null; rm -f /tmp/fx14.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_fx14
BUILD_SHA=k9smoke PORT=8274 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_fx14 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/fx14srv.log 2>&1 < /dev/null &
echo $! > /tmp/fx14.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8274/
