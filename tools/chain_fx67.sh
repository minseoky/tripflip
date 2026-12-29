#!/bin/bash
# 큐: FX61 종료 후 FX67(잭팟 모순 코인 확률 0) 자동 시작 — coins.json 직렬
cd /home/agent/work/tripflip
until [ -f .done/FX61_conditional_face_sentence_colors ]; do sleep 60; done
MAXT=150 bash tools/run_agents.sh sonnet FX67_jackpot_zero_contradiction >/dev/null 2>&1
