#!/bin/bash
cd /home/agent/work/tripflip
# 규칙집·린트를 먼저(문구 감사 TXT1a 와 병렬)
MAXT=250 bash tools/run_agents.sh fable TXT2a_slop_rules >/dev/null 2>&1
MAXT=350 bash tools/run_agents.sh sonnet TXT2b_slop_lint >/dev/null 2>&1 &
until [ -f .done/TXT1a_text_diet_audit ]; do sleep 30; done
wait
# 재작성(TXT1b)을 최우선, FX25/26(연출·위계)는 병렬, 문구 적용(TXT1c)은 TXT1b 직후
MAXT=300 bash tools/run_agents.sh fable TXT1b_text_diet_new >/dev/null 2>&1 &
until [ -f .done/FX24_reward_event_intent_fix ]; do sleep 30; done
MAXT=400 bash tools/run_agents.sh sonnet FX25_tempo_emphasis FX26_info_hierarchy_onboarding >/dev/null 2>&1 &
until [ -f .done/TXT1b_text_diet_new ]; do sleep 30; done
MAXT=400 bash tools/run_agents.sh sonnet TXT1c_text_diet_apply >/dev/null 2>&1
wait
MAXT=300 bash tools/run_agents.sh sonnet BAL7_safe_strategy >/dev/null 2>&1
