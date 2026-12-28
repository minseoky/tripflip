#!/bin/bash
cd /home/agent/work/tripflip
until [ -f .done/TXT1a_text_diet_audit ] && [ -f .done/D3_curse_impl ] && [ -f .done/FX23_curse_aura_grades ] && [ -f .done/D4_job_coins_impl ] && [ -f .done/A7_job_coin_art ]; do sleep 30; done
MAXT=250 bash tools/run_agents.sh fable TXT1b_text_diet_new >/dev/null 2>&1
MAXT=400 bash tools/run_agents.sh sonnet TXT1c_text_diet_apply >/dev/null 2>&1
