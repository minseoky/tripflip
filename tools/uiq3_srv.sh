#!/bin/bash
# UIQ3 로컬 서버.  usage: bash tools/uiq3_srv.sh start|stop            → 작업 트리(after) 포트 8342
#                          bash tools/uiq3_srv.sh start-base|stop-base  → HEAD 사본(out/uiq3_base, before) 포트 8343
W=/home/agent/work/tripflip
case "$1" in
  stop) kill "$(cat /tmp/uiq3.pid)" 2>/dev/null; rm -f /tmp/uiq3.pid; echo stopped; exit 0 ;;
  stop-base) kill "$(cat /tmp/uiq3b.pid)" 2>/dev/null; rm -f /tmp/uiq3b.pid; echo stopped; exit 0 ;;
esac
mkdir -p $W/out/uiq3
if [ "$1" = start-base ]; then
  [ -d $W/out/uiq3_base ] || git -C $W worktree add --detach $W/out/uiq3_base HEAD >/dev/null 2>&1
  mkdir -p $W/out/qa_store_uiq3b
  cd $W/out/uiq3_base
  BUILD_SHA=uiq3b PORT=8343 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_uiq3b DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/uiq3bsrv.log 2>&1 < /dev/null &
  echo $! > /tmp/uiq3b.pid
  sleep 1.5
  curl -s -o /dev/null -w "base http %{http_code}\n" http://127.0.0.1:8343/
  exit 0
fi
mkdir -p $W/out/qa_store_uiq3
cd $W
BUILD_SHA=uiq3 PORT=8342 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_uiq3 DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/uiq3srv.log 2>&1 < /dev/null &
echo $! > /tmp/uiq3.pid
sleep 1.5
curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8342/
