#!/bin/bash
# 큐: FX58(불꽃 배지·문구 점검) 종료 후 FX60(체력·방어도 막대 색) 자동 시작
cd /home/agent/work/tripflip
until [ -f .done/FX58_flame_badge_and_text_audit ]; do sleep 60; done
MAXT=200 bash tools/run_agents.sh sonnet FX60_hp_block_bar_colors >/dev/null 2>&1
