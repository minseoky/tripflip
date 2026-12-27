#!/bin/bash
# FX8 로컬 서버(포트 8258) 시작/정지.  usage: bash tools/fx8_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat $W/out/fx8/srv.pid)" 2>/dev/null; rm -f $W/out/fx8/srv.pid; echo stopped; exit 0; fi
cd $W
mkdir -p out/fx8 out/fx8/data
PORT=8258 HOST=127.0.0.1 STORE_DIR=$W/out/fx8/data DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >out/fx8/srv.log 2>&1 < /dev/null &
echo $! > out/fx8/srv.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8258/
