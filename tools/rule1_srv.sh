#!/bin/bash
# RULE1 로컬 서버(포트 8300).  usage: bash tools/rule1_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat /tmp/rule1.pid)" 2>/dev/null; rm -f /tmp/rule1.pid; echo stopped; exit 0; fi
cd $W
mkdir -p /tmp/rule1data
PORT=8300 HOST=127.0.0.1 STORE_DIR=/tmp/rule1data DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/rule1srv.log 2>&1 < /dev/null &
echo $! > /tmp/rule1.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8300/
