#!/bin/bash
# 큐: FX57(상점 호버) 종료 후 FX59(상점 강화 1회 + 깜빡임) 자동 시작 — shop.js 직렬 보장
cd /home/agent/work/tripflip
until [ -f .done/FX57_shop_hover_bottom_panel ]; do sleep 60; done
MAXT=200 bash tools/run_agents.sh sonnet FX59_shop_upgrade_once_and_flicker >/dev/null 2>&1
