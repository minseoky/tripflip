#!/bin/bash
# FX81 컷신 2장면 캡처: 서버 8388 기동 → uiq0 cutscene 캡처 → out/fx81 로 복사 → 서버 종료
cd /home/agent/work/tripflip
mkdir -p out/fx81
PORT=8388 HOST=127.0.0.1 STORE_DIR=/tmp/fx81_store DEV_MODE=1 COOKIE_SECURE=false node src/server/server.js >/tmp/fx81.log 2>&1 &
PID=$!
sleep 2
for m in pc touch; do
  timeout 55 docker run --rm --network host -v /home/agent/work/tripflip:/w -w /w lunch-pw:1 python3 tools/uiq0_shots.py http://127.0.0.1:8388 $m cutscene
  f=$(ls out/uiq0/cutscene_intro_1_* | grep -E "$( [ $m = pc ] && echo 1280 || echo 844)" | head -1)
  cp "$f" out/fx81/intro_scene2_$m.png
done
kill $PID
ls -l out/fx81
