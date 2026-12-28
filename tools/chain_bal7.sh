#!/bin/bash
cd /home/agent/work/tripflip
until [ -f .done/BAL8_regression ] && [ -f .done/BAL9_curse_retune ]; do sleep 30; done
MAXT=300 bash tools/run_agents.sh sonnet BAL7_safe_strategy >/dev/null 2>&1
