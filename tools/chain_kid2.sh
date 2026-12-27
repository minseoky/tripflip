#!/bin/bash
cd /home/agent/work/tripflip
until [ -f .done/T1_tutorial_v2 ] && [ -f .done/M1_v2_text_review ] && [ -f .done/CUR1_curse_autotoss ] && [ -f .done/FX14_item_slots_overlap ]; do sleep 30; done
MAXT=400 bash tools/run_agents.sh sonnet PT7_kid_v2 >/dev/null 2>&1
