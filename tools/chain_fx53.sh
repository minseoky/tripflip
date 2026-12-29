#!/bin/bash
cd /home/agent/work/tripflip
until [ -f .done/RS1_result_stats ] && [ -f .done/FX52_map_preview_mismatch ]; do sleep 30; done
MAXT=150 bash tools/run_agents.sh sonnet FX53_act_floor_label >/dev/null 2>&1
