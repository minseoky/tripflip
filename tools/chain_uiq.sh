#!/bin/bash
cd /home/agent/work/tripflip
# 1차 병렬: 파일 소유권이 겹치지 않는 4개.
for n in UIQ2_act_palettes_backgrounds UIQ3_effect_tiers UIQ5_typography_nonpixel_toggle UIQ6_status_intent_icons; do
  ( MAXT=400 bash tools/run_agents.sh sonnet $n >/dev/null 2>&1 ) &
done
wait
# 2차 병렬: HUD ∥ 메타 화면(선행: 팔레트·폰트·아이콘).
for n in UIQ1_battle_hud_heat_strip UIQ4_meta_screens_polish; do
  ( MAXT=450 bash tools/run_agents.sh sonnet $n >/dev/null 2>&1 ) &
done
wait
