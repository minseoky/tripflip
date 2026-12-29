#!/bin/bash
# 큐: FX58 종료 후 FX61(조건부 면 문장화·분기 색) 자동 시작 — text.js·coins.json 직렬 보장
cd /home/agent/work/tripflip
until [ -f .done/FX58_flame_badge_and_text_audit ]; do sleep 60; done
MAXT=220 bash tools/run_agents.sh sonnet FX61_conditional_face_sentence_colors >/dev/null 2>&1
