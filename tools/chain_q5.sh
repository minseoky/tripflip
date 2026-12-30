#!/bin/bash
# SLOP4(승인 문구 적용) -> FX74(분홍 칩 스택 아이콘). CONTI1 은 별도 병렬(읽기 전용).
cd /home/agent/work/tripflip
MAXT=200 bash tools/run_agents.sh sonnet SLOP4_apply_approved_story >/dev/null 2>&1
MAXT=250 bash tools/run_agents.sh sonnet FX74_pink_chip_stack_icon >/dev/null 2>&1
