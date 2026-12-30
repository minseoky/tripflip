#!/bin/bash
# INTRO3: A(자산) -> B(C1-C4) ∥ C(C7-C8) -> D(C5-C6) -> E(병합+러프). INTRO2 종료 후 시작.
cd /home/agent/work/tripflip
until [ -f .done/INTRO2_hand_chopsticks_lofi ]; do sleep 45; done
MAXT=250 bash tools/run_agents.sh opus INTRO3A_new_assets >/dev/null 2>&1
MAXT=300 bash tools/run_agents.sh opus INTRO3B_c1_c4_acting >/dev/null 2>&1 &
MAXT=250 bash tools/run_agents.sh opus INTRO3C_c7_c8_flatten_arrive >/dev/null 2>&1 &
wait
MAXT=300 bash tools/run_agents.sh opus INTRO3D_c5_c6_melt_tunnel >/dev/null 2>&1
MAXT=300 bash tools/run_agents.sh opus INTRO3E_merge_rough_render >/dev/null 2>&1
