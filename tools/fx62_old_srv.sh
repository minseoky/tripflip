#!/bin/bash
# FX62 「전」 캡처용: out/fx62/old(HEAD 의 picker·reward·pending·reward_layout + 나머지는 작업 트리 복사본)를 포트 8358 로. usage: start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/fx62old.pid)" 2>/dev/null; rm -f /tmp/fx62old.pid; echo stopped; exit 0; fi
cd $W/out/fx62/old
BUILD_SHA=fx62old PORT=8358 HOST=127.0.0.1 STORE_DIR=$W/out/fx62/qa_old DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/fx62old.log 2>&1 < /dev/null &
echo $! > /tmp/fx62old.pid
sleep 2
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8358/
