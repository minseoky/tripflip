#!/bin/bash
cd /home/agent/work/tripflip
until [ -f .done/FX36_tooltip_font_scale ] && [ -f .done/FX32_coin_ref_and_consume ]; do sleep 30; done
MAXT=350 bash tools/run_agents.sh sonnet FX45_green_pass >/dev/null 2>&1
