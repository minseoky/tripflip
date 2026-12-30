#!/bin/bash
# 순차 큐 2(주인님 지시: 충돌·CPU 부하 가능성이 있으면 병렬 금지). FX75 가 끝난 뒤:
cd /home/agent/work/tripflip
until [ -f .done/FX75_shop_jackpot_odds_visible ]; do sleep 45; done
run() { MAXT=$1 bash tools/run_agents.sh $2 $3 >/dev/null 2>&1; }
run 250 opus FX76_jackpot_audit_adjust
run 250 sonnet FX74_pink_chip_stack_icon
run 200 sonnet SAVE1_story_meta
run 250 sonnet DP1_challenge_mode
run 200 sonnet ST4_hide_ladder
run 300 opus VER2b_visual_review_rest
run 250 opus INTRO3A_new_assets
run 300 opus INTRO3B_c1_c4_acting
run 250 opus INTRO3C_c7_c8_flatten_arrive
run 300 opus INTRO3D_c5_c6_melt_tunnel
run 300 opus INTRO3E_merge_rough_render
