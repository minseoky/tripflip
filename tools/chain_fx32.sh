#!/bin/bash
cd /home/agent/work/tripflip
until [ -f .done/FX30_coin_info_everywhere ] && [ -f .done/TERM1_term_ambiguity ] && [ -f .done/FX33_conditional_face_text ]; do sleep 30; done
MAXT=300 bash tools/run_agents.sh sonnet FX32_coin_ref_and_consume >/dev/null 2>&1
