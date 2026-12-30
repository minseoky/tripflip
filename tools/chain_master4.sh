#!/bin/bash
# 순차 큐 4: FX77 종료 후 FX78 -> INTRO3B..E
cd /home/agent/work/tripflip
until [ -f .done/FX77_jackpot_lock_null_jinx_pouch_odds ]; do sleep 45; done
run() { MAXT=$1 bash tools/run_agents.sh $2 $3 >/dev/null 2>&1; }
run 200 sonnet FX78_face_heat_text_mismatch
run 200 sonnet FX79_mobile_odds_unify_bold
run 300 opus INTRO3B_c1_c4_acting
run 250 opus INTRO3C_c7_c8_flatten_arrive
run 300 opus INTRO3D_c5_c6_melt_tunnel
run 300 opus INTRO3E_merge_rough_render
