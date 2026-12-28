#!/bin/bash
cd /home/agent/work/tripflip
until [ -f .done/FX29a_battle_ux ]; do sleep 30; done
MAXT=300 bash tools/run_agents.sh sonnet FX30_coin_info_everywhere >/dev/null 2>&1
