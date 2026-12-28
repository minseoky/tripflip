#!/bin/bash
# FX22: "전" 사본(/tmp/fx22_before, 엔진 HEAD) 서버 포트 8286.  usage: bash tools/fx22_srvb.sh start|stop
if [ "$1" = stop ]; then kill "$(cat /tmp/fx22b.pid)" 2>/dev/null; rm -f /tmp/fx22b.pid; echo stopped; exit 0; fi
cd /tmp/fx22_before
mkdir -p out/store
BUILD_SHA=fx22b PORT=8286 HOST=127.0.0.1 STORE_DIR=/tmp/fx22_before/out/store DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/fx22b.log 2>&1 < /dev/null &
echo $! > /tmp/fx22b.pid
sleep 2
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8286/
