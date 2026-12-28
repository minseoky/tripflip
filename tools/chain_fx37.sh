#!/bin/bash
cd /home/agent/work/tripflip
until [ -f .done/FX29b_meta_screens_ux ]; do sleep 30; done
MAXT=300 bash tools/run_agents.sh sonnet FX37_relic_skip >/dev/null 2>&1
