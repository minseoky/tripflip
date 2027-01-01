#!/bin/bash
# FX81 스모크: 서버 8388 → smoke_c1 (BASE 는 환경변수)
cd /home/agent/work/tripflip
PORT=8388 HOST=127.0.0.1 STORE_DIR=/tmp/fx81_store DEV_MODE=1 COOKIE_SECURE=false node src/server/server.js >/tmp/fx81.log 2>&1 &
PID=$!
sleep 2
nice timeout 280 docker run --rm --network host -e BASE=http://127.0.0.1:8388 -v /home/agent/work/tripflip:/w -w /w lunch-pw:1 python3 tools/smoke_c1.py 2>&1 | tail -5
kill $PID
