#!/bin/bash
cd /home/agent/work/tripflip
MAXT=350 bash tools/run_agents.sh fable F5_curse_design >/dev/null 2>&1 &
MAXT=350 bash tools/run_agents.sh sonnet BAL5_relic_nerf >/dev/null 2>&1 &
wait
until [ -f .done/FX22_curse_timing ] && [ -f .done/BAL3_coin_pool ]; do sleep 30; done
MAXT=400 bash tools/run_agents.sh sonnet D3_curse_impl A6_curse_art FX23_curse_aura_grades >/dev/null 2>&1
MAXT=350 bash tools/run_agents.sh sonnet BAL4_curse >/dev/null 2>&1
