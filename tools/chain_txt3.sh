#!/bin/bash
cd /home/agent/work/tripflip
until [ -f .done/TXT1a_text_diet_audit ] && [ -f .done/D4_job_coins_impl ] && [ -f .done/A7_job_coin_art ] && [ -f .done/FX24_reward_event_intent_fix ]; do sleep 30; done
MAXT=250 bash tools/run_agents.sh fable TXT1b_text_diet_new >/dev/null 2>&1 &
MAXT=400 bash tools/run_agents.sh sonnet FX25_tempo_emphasis FX26_info_hierarchy_onboarding >/dev/null 2>&1 &
wait
MAXT=400 bash tools/run_agents.sh sonnet TXT1c_text_diet_apply >/dev/null 2>&1
MAXT=300 bash tools/run_agents.sh sonnet BAL7_safe_strategy >/dev/null 2>&1
