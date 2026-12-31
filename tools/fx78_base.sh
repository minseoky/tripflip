#!/bin/bash
# FX78 기준선: HEAD 의 코드·데이터로 서버(포트 8384)를 띄워 fx34 툴팁 감사를 비교한다.  usage: bash tools/fx78_base.sh start|audit|stop
W=/home/agent/work/tripflip
BD=$W/out/fx78/base
if [ "$1" = stop ]; then kill "$(cat /tmp/fx78b.pid)" 2>/dev/null; rm -f /tmp/fx78b.pid; echo stopped; exit 0; fi
if [ "$1" = start ]; then
  rm -rf $BD; mkdir -p $BD
  cd $W
  tar --exclude=./out --exclude=./.git --exclude=./node_modules -cf - . | tar -xf - -C $BD
  [ -d node_modules ] && ln -s $W/node_modules $BD/node_modules
  for f in src/shared/v2/tuning.js src/shared/v2/migrate.js src/shared/v2/keywords.js data/v2/coins.json data/v2/keywords.json; do git show HEAD:$f > $BD/$f; done
  cd $BD
  BUILD_SHA=fx78b PORT=8384 HOST=127.0.0.1 STORE_DIR=$W/out/qa_store_fx78b DEV_MODE=1 COOKIE_SECURE=false setsid node src/server/server.js >/tmp/fx78bsrv.log 2>&1 < /dev/null &
  echo $! > /tmp/fx78b.pid
  sleep 1.5
  curl -s -o /dev/null -w "http %{http_code}\n" http://127.0.0.1:8384/
  exit 0
fi
D="nice -n 10 docker run --rm --network host -v $W:/w -w /w lunch-pw:1 python3"
timeout 1500 $D tools/tooltip_audit.py http://127.0.0.1:8384 --fx34 > $W/out/fx78/base_fx34.log 2>&1
echo "exit $?" >> $W/out/fx78/base_fx34.log
