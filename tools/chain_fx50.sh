#!/bin/bash
cd /home/agent/work/tripflip
until [ -f .done/FX49_plan2_found_bugs ]; do sleep 30; done
MAXT=120 bash tools/run_agents.sh sonnet FX50_remove_overkill_display >/dev/null 2>&1
