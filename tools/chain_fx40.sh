#!/bin/bash
cd /home/agent/work/tripflip
until [ -f .done/FX38_relic_card_text_fit ]; do sleep 30; done
MAXT=200 bash tools/run_agents.sh sonnet FX40_relic_click_take >/dev/null 2>&1
