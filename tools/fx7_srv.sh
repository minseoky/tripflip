#!/bin/bash
# FX7 로컬 서버(포트 8257) 시작/정지.  usage: bash tools/fx7_srv.sh start|stop [ROOT]   (ROOT: 비교용 이전 코드 worktree 경로, 기본 = 작업 트리)
W=${2:-/home/agent/work/tripflip}
if [ "$1" = stop ]; then kill "$(cat /tmp/fx7.pid)" 2>/dev/null; rm -f /tmp/fx7.pid; echo stopped; exit 0; fi
cd $W
mkdir -p /tmp/fx7data
PORT=8257 HOST=127.0.0.1 STORE_DIR=/tmp/fx7data DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/fx7srv.log 2>&1 < /dev/null &
echo $! > /tmp/fx7.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8257/
