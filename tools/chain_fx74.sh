#!/bin/bash
cd /home/agent/work/tripflip
until [ -f .done/START1_starter_pool_8coins ]; do sleep 45; done
MAXT=250 bash tools/run_agents.sh sonnet FX74_pink_chip_stack_icon >/dev/null 2>&1
