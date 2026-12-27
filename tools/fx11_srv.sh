#!/bin/bash
# FX11 로컬 서버(포트 8261).  usage: bash tools/fx11_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/fx11.pid)" 2>/dev/null; rm -f /tmp/fx11.pid; echo stopped; exit 0; fi
cd $W
mkdir -p /tmp/fx11data
PORT=8261 HOST=127.0.0.1 STORE_DIR=/tmp/fx11data DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/fx11srv.log 2>&1 < /dev/null &
echo $! > /tmp/fx11.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8261/
