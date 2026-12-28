#!/bin/bash
cd /home/agent/work/tripflip
MAXT=300 bash tools/run_agents.sh fable TXT1b1_events TXT1b2_coins_relics TXT1b3_world TXT1b4_code_strings >/dev/null 2>&1 &
MAXT=400 bash tools/run_agents.sh sonnet FX25_tempo_emphasis FX26_info_hierarchy_onboarding INT1_integration_prep >/dev/null 2>&1 &
until [ -f .done/TXT1b1_events ] && [ -f .done/TXT1b2_coins_relics ] && [ -f .done/TXT1b3_world ] && [ -f .done/TXT1b4_code_strings ] && [ -f .done/TXT2b_slop_lint ]; do sleep 30; done
MAXT=400 bash tools/run_agents.sh sonnet TXT1c_text_diet_apply >/dev/null 2>&1
until [ -f .done/BAL4_curse ] && [ -f .done/BAL6_job_weights ]; do sleep 30; done
MAXT=300 bash tools/run_agents.sh sonnet BAL7_safe_strategy >/dev/null 2>&1
wait
