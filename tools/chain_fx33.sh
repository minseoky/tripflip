#!/bin/bash
cd /home/agent/work/tripflip
until [ -f .done/FX30_coin_info_everywhere ] && [ -f .done/TERM1_term_ambiguity ] && [ -f .done/FX41_tooltip_tiers ]; do sleep 30; done
MAXT=300 bash tools/run_agents.sh sonnet FX33_conditional_face_text >/dev/null 2>&1
