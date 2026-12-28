#!/bin/bash
cd /home/agent/work/tripflip
MAXT=300 bash tools/run_agents.sh sonnet RULE1_heat_decay3 FX28_intent_accuracy_phase FX29a_battle_ux ART1_missing_art_loading >/dev/null 2>&1 &
MAXT=300 bash tools/run_agents.sh fable TXT3_slop_round2 >/dev/null 2>&1 &
( until [ -f .done/FX27_final_ui_fixes ]; do sleep 30; done; MAXT=300 bash tools/run_agents.sh sonnet FX29b_meta_screens_ux >/dev/null 2>&1 ) &
( until [ -f .done/FX28_intent_accuracy_phase ]; do sleep 30; done; MAXT=250 bash tools/run_agents.sh sonnet ENC1_encounter_variety >/dev/null 2>&1 ) &
wait
