#!/bin/bash
cd /home/agent/work/tripflip
until [ -f .done/FX41_tooltip_tiers ]; do sleep 30; done
MAXT=200 bash tools/run_agents.sh sonnet FX42_remove_dwell_detail >/dev/null 2>&1
