#!/bin/bash
cd /home/agent/work/tripflip
until [ -f .done/FX33_conditional_face_text ]; do sleep 30; done
MAXT=250 bash tools/run_agents.sh sonnet FX44_jackpot_row >/dev/null 2>&1
