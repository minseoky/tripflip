#!/bin/bash
cd /home/agent/work/tripflip
until [ -f .done/FX46_act_text_boss_branches ] && [ -f .done/FX47_sampleplay_bugs ]; do sleep 30; done
MAXT=300 bash tools/run_agents.sh sonnet FX48_review_findings2 >/dev/null 2>&1
