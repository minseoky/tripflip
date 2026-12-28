#!/bin/bash
cd /home/agent/work/tripflip
MAXT=350 bash tools/run_agents.sh fable F6_job_coins >/dev/null 2>&1
until [ -f .done/D3_curse_impl ] && [ -f .done/A6_curse_art ] && [ -f .done/FX23_curse_aura_grades ]; do sleep 30; done
MAXT=400 bash tools/run_agents.sh sonnet D4_job_coins_impl A7_job_coin_art >/dev/null 2>&1
MAXT=350 bash tools/run_agents.sh sonnet BAL6_job_weights >/dev/null 2>&1
