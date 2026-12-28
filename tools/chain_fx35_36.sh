#!/bin/bash
cd /home/agent/work/tripflip
(
until [ -f .done/FX30_coin_info_everywhere ] && [ -f .done/FX41_tooltip_tiers ]; do sleep 30; done
MAXT=300 bash tools/run_agents.sh sonnet FX35_upgrade_marks >/dev/null 2>&1
) &
until [ -f .done/FX34_tooltip_stacking ] && [ -f .done/FX31_status_keyword_clarity ]; do sleep 30; done
MAXT=300 bash tools/run_agents.sh sonnet FX36_tooltip_font_scale >/dev/null 2>&1
wait
