#!/bin/bash
# 릴리스 게이트가 끝난 뒤 FX82 시작(진행 중 편집이 릴리스에 섞이지 않게)
cd /home/agent/work/tripflip
sleep 30
while pgrep -f "tools/release.sh" >/dev/null; do sleep 30; done
sleep 90
while pgrep -f "tools/release.sh" >/dev/null; do sleep 30; done
MAXT=200 bash tools/run_agents.sh sonnet FX82_heat_icon_unify
# FX82 종료 뒤: 기존 감시자가 끝나길 기다렸다가 새 목록(FX82 포함)으로 감시자 재시작
while pgrep -f "tools/release_watch.sh" >/dev/null; do sleep 30; done
bash tools/release_watch.sh
