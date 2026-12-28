#!/bin/bash
cd /home/agent/work/tripflip
MAXT=400 bash tools/run_agents.sh fable TXT1a_text_diet_audit >/dev/null 2>&1 &
MAXT=300 bash tools/run_agents.sh sonnet FX24_reward_event_intent_fix >/dev/null 2>&1 &
wait
