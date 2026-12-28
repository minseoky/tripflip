#!/bin/bash
# ART1 로컬 서버.  usage: bash tools/art1_srv.sh start|stop
#   8304 = 현재 작업 트리(after), 8305 = HEAD 스냅샷(before, /tmp/art1_base 에 git archive)
W=/home/agent/work/tripflip
if [ "$1" = stop ]; then
  for f in /tmp/art1_a.pid /tmp/art1_b.pid; do [ -f $f ] && kill "$(cat $f)" 2>/dev/null; rm -f $f; done
  echo stopped; exit 0
fi
cd $W
mkdir -p $W/out/qa_store_art1a $W/out/qa_store_art1b
if [ ! -d /tmp/art1_base/src ]; then mkdir -p /tmp/art1_base && git archive HEAD | tar -x -C /tmp/art1_base; fi
BUILD_SHA=art1a PORT=8304 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_art1a DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/art1a.log 2>&1 < /dev/null &
echo $! > /tmp/art1_a.pid
BUILD_SHA=art1b PORT=8305 HOST=127.0.0.1 ROOT_DIR=/tmp/art1_base STORE_DIR=$W/out/qa_store_art1b DEV_MODE=1 COOKIE_SECURE=false setsid node /tmp/art1_base/src/server/server.js >/tmp/art1b.log 2>&1 < /dev/null &
echo $! > /tmp/art1_b.pid
sleep 1.5
curl -s -o /dev/null -w "after http %{http_code}\n" http://127.0.0.1:8304/
curl -s -o /dev/null -w "before http %{http_code}\n" http://127.0.0.1:8305/
