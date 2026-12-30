#!/bin/bash
cd /home/agent/work/tripflip
until [ -f .done/SLOP4_apply_approved_story ]; do sleep 45; done
MAXT=120 bash tools/run_agents.sh sonnet SLOP5_two_approved_lines >/dev/null 2>&1
