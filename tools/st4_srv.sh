#!/bin/bash
# ST4 로컬 서버(포트 8378).  usage: bash tools/st4_srv.sh start|stop
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then kill "$(cat $W/out/st4/srv.pid)" 2>/dev/null; rm -f $W/out/st4/srv.pid; echo stopped; exit 0; fi
cd $W
mkdir -p $W/out/st4 $W/out/qa_store_st4
BUILD_SHA=st4 PORT=8378 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_st4 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >$W/out/st4/srv.log 2>&1 < /dev/null &
echo $! > $W/out/st4/srv.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8378/
