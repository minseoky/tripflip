#!/bin/bash
cd /home/agent/work/tripflip
until [ -f .done/INTRO2_hand_chopsticks_lofi ]; do sleep 30; done
MAXT=120 bash tools/run_agents.sh opus INTRO2B_global_lowres_levels >/dev/null 2>&1
