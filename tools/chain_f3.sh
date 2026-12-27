#!/bin/bash
cd /home/agent/work/tripflip
until [ -f .done/PT6_child ] && [ -f .done/BOT2_depth ]; do sleep 30; done
MAXT=300 bash tools/run_agents.sh fable F3_redesign >/dev/null 2>&1
