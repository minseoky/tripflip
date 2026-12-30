#!/bin/bash
# 다음 릴리스 성공 또는 VER1 완료 때 종료한다 — 종료 알림(notify_on_complete)으로 주인님께 바로 보고하기 위한 대기기.
cd /home/agent/work/tripflip
base=$(wc -l < out/release/releases.txt)
while true; do
  now=$(wc -l < out/release/releases.txt)
  if [ "$now" -gt "$base" ]; then echo "NEW RELEASE: $(tail -1 out/release/releases.txt)"; exit 0; fi

  sleep 30
done
