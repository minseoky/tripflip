#!/bin/bash
# FX81 종료(.done) 뒤에 FX82 시작(순차 큐)
cd /home/agent/work/tripflip
while [ ! -f .done/FX81_cutscene_mushroom_floor_text ]; do sleep 30; done
sleep 20
MAXT=200 bash tools/run_agents.sh sonnet FX82_heat_icon_unify
