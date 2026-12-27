#!/bin/bash
cd /home/agent/work/tripflip
until [ -f .done/T1_tutorial_v2 ] && [ -f .done/FX14_item_slots_overlap ] && [ -f .done/FX15_hover_coin_spin ] && [ -f .done/CUR1_curse_autotoss ] && [ -f .done/M1_v2_text_review ]; do sleep 30; done
MAXT=350 bash tools/run_agents.sh sonnet SW1_v2_default >/dev/null 2>&1
