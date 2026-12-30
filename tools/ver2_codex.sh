#!/bin/bash
# VER2: 도감 코인 상세 캡처 3해상도(포트 8369). usage: bash tools/ver2_codex.sh
W=/home/agent/work/tripflip
cd $W
for R in 1280x720 1366x768 844x390; do
  timeout 110 nice -n 10 docker run --rm --network host -v $W:/w -w /w lunch-pw:1 python3 tools/fx66_shots.py http://localhost:8369 $R ver2 "네온 잽" "히드라 젤리" "소리굽쇠" "혜성" "???" 2>&1 | tail -3
done
