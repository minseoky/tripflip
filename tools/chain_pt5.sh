#!/bin/bash
cd /home/agent/work/tripflip
until [ -f .done/FX4_story ]; do sleep 30; done
MAXT=350 bash tools/run_agents.sh sonnet PT5_slop2 >/dev/null 2>&1
