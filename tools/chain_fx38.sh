#!/bin/bash
cd /home/agent/work/tripflip
until [ -f .done/FX37_relic_skip ]; do sleep 30; done
MAXT=300 bash tools/run_agents.sh sonnet FX38_relic_card_text_fit >/dev/null 2>&1
