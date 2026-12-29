#!/bin/bash
cd /home/agent/work/tripflip
until [ -f .done/FX50_remove_overkill_display ]; do sleep 30; done
MAXT=300 bash tools/run_agents.sh sonnet FX51_block_heat_mult >/dev/null 2>&1
until [ -f .done/FX51_block_heat_mult ]; do sleep 30; done
MAXT=350 bash tools/run_agents.sh sonnet BAL11_block_mult_rebalance >/dev/null 2>&1
