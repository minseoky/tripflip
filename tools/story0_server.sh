#!/bin/bash
# STORY0 캡처용 로컬 서버(포트 8340). 사용: tools/story0_server.sh start|stop
W=/home/agent/work/tripflip
D=$W/out/story0
mkdir -p $D/store
if [ "$1" = start ]; then
  cd $W
  PORT=8340 STORE_DIR=$D/store DEV_MODE=1 COOKIE_SECURE=false nohup node src/server/server.js > $D/server.log 2>&1 &
  echo $! > $D/server.pid
  sleep 2
  curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8340/
  echo "pid $(cat $D/server.pid)"
elif [ "$1" = stop ]; then
  [ -f $D/server.pid ] && kill "$(cat $D/server.pid)" && echo stopped
fi
