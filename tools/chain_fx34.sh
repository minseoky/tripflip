#!/bin/bash
cd /home/agent/work/tripflip
until [ -f .done/FX30_coin_info_everywhere ]; do sleep 30; done
MAXT=300 bash tools/run_agents.sh sonnet FX34_tooltip_stacking >/dev/null 2>&1
