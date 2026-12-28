#!/bin/bash
cd /home/agent/work/tripflip
MAXT=400 bash tools/run_agents.sh sonnet D3_curse_impl A6_curse_art FX23_curse_aura_grades >/dev/null 2>&1
until [ -f .done/BAL5_relic_nerf ]; do sleep 30; done
MAXT=350 bash tools/run_agents.sh sonnet BAL4_curse >/dev/null 2>&1
