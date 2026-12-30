#!/bin/bash
# DP1 로컬 서버(포트 8377).  usage: bash tools/dp1_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat $W/out/dp1/srv.pid)" 2>/dev/null; rm -f $W/out/dp1/srv.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/dp1 $W/out/qa_store_dp1
BUILD_SHA=dp1 PORT=8377 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_dp1 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >$W/out/dp1/srv.log 2>&1 < /dev/null &
echo $! > $W/out/dp1/srv.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8377/
