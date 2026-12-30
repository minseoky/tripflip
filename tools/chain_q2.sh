#!/bin/bash
# 큐: FX72(사소한 UI 흠) → VER2(육안 점검) → BAL12(밸런스 재측정) 순차 실행
cd /home/agent/work/tripflip
MAXT=150 bash tools/run_agents.sh sonnet FX72_minor_ui_flaws >/dev/null 2>&1
MAXT=200 bash tools/run_agents.sh sonnet VER2_visual_review >/dev/null 2>&1
MAXT=250 bash tools/run_agents.sh sonnet BAL12_remeasure_current >/dev/null 2>&1
