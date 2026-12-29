#!/bin/bash
# 큐: CX1(이벤트 도감, codex.js 소유) 종료 후 FX66(도감 코인 패널 통일) 자동 시작
cd /home/agent/work/tripflip
until [ -f .done/CX1_event_codex ]; do sleep 60; done
MAXT=200 bash tools/run_agents.sh sonnet FX66_codex_coin_panel_uniform >/dev/null 2>&1
