#!/bin/bash
# 큐: FX58 종료 후 FX68(배드 바이브 용어 일원화) 자동 시작
cd /home/agent/work/tripflip
until [ -f .done/FX58_flame_badge_and_text_audit ]; do sleep 60; done
MAXT=150 bash tools/run_agents.sh sonnet FX68_bad_vibe_term_unify >/dev/null 2>&1
