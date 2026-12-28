#!/bin/bash
# FX29b 로컬 서버(포트 8303).  usage: bash tools/fx29b_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/fx29b.pid)" 2>/dev/null; rm -f /tmp/fx29b.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/qa_store_fx29b $W/out/fx29b
BUILD_SHA=fx29b PORT=8303 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_fx29b DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/fx29bsrv.log 2>&1 < /dev/null &
echo $! > /tmp/fx29b.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8303/
