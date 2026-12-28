#!/bin/bash
cd /home/agent/work/tripflip
# 모든 문구·UI·수치 작업이 끝난 뒤(같은 데이터 파일을 만지는 에이전트가 없을 때) 마지막으로.
until [ -f .done/BAL8_regression ] && [ -f .done/BAL9_curse_retune ] && [ -f .done/BAL7_safe_strategy ] \
   && [ -f .done/FX32_coin_ref_and_consume ] && [ -f .done/FX33_conditional_face_text ] && [ -f .done/FX34_tooltip_stacking ] \
   && [ -f .done/FX36_tooltip_font_scale ] && [ -f .done/FX43_codex_tip_and_unfold_labels ] && [ -f .done/FX44_jackpot_row ] && [ -f .done/FX45_green_pass ]; do sleep 60; done
MAXT=400 bash tools/run_agents.sh sonnet BAL10_strategy_pass >/dev/null 2>&1
