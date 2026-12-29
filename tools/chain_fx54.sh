#!/bin/bash
cd /home/agent/work/tripflip
until [ -f .done/UIQ7_followup_polish ]; do sleep 60; done
MAXT=200 bash tools/run_agents.sh sonnet FX54_shop_input_consistency >/dev/null 2>&1
MAXT=200 bash tools/run_agents.sh sonnet FX55_relic_fly_to_tray >/dev/null 2>&1
