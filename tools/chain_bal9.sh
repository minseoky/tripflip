#!/bin/bash
cd /home/agent/work/tripflip
until [ -f .done/BAL8_regression ]; do sleep 30; done
MAXT=300 bash tools/run_agents.sh sonnet BAL9_curse_retune >/dev/null 2>&1
