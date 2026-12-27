#!/bin/bash
cd /home/agent/work/tripflip
until [ -f .done/FX5_explain_subject ]; do sleep 30; done
MAXT=250 bash tools/run_agents.sh sonnet FX8_mark_dead_target >/dev/null 2>&1
