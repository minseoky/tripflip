#!/bin/bash
cd /home/agent/work/tripflip
until [ -f .done/FX41_tooltip_tiers ]; do sleep 30; done
MAXT=250 bash tools/run_agents.sh sonnet FX43_codex_tip_and_unfold_labels >/dev/null 2>&1
