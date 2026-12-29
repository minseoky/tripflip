#!/bin/bash
cd /home/agent/work/tripflip
until [ -f .done/UIQ1_battle_hud_heat_strip ]; do sleep 60; done
MAXT=350 bash tools/run_agents.sh sonnet UIQ7_followup_polish >/dev/null 2>&1
MAXT=200 bash tools/run_agents.sh sonnet CX1_event_codex >/dev/null 2>&1
MAXT=300 bash tools/run_agents.sh sonnet CUR1_house_chip_currency >/dev/null 2>&1
MAXT=350 bash tools/run_agents.sh sonnet BUST1_bust_no_exception >/dev/null 2>&1
