#!/bin/bash
cd /home/agent/work/tripflip
until [ -f .done/F4_coin_pool_v2 ] && [ -f .done/FX17_kid2_engine ] && [ -f .done/FX18_damage_breakdown ] && [ -f .done/FX19_manual_relic_fx ]; do sleep 30; done
MAXT=400 bash tools/run_agents.sh sonnet D2_coin_pool_impl A5_coin_art_new >/dev/null 2>&1
MAXT=350 bash tools/run_agents.sh sonnet BAL3_coin_pool >/dev/null 2>&1
