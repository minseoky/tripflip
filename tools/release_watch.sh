#!/bin/bash
# 작업 완료(.done)마다 릴리스를 시도하는 감시자. 게이트(테스트·스모크·린트) 통과 때만 배포, 실패하면 재시도.
cd /home/agent/work/tripflip
TASKS="INT1_integration_prep RULE1_heat_decay3 FX28_intent_accuracy_phase FX29a_battle_ux ART1_missing_art_loading TXT3_slop_round2 FX27_final_ui_fixes FX29b_meta_screens_ux ENC1_encounter_variety FX30_coin_info_everywhere FX31_status_keyword_clarity TERM1_term_ambiguity FX32_coin_ref_and_consume FX41_tooltip_tiers FX42_remove_dwell_detail FX43_codex_tip_and_unfold_labels FX44_jackpot_row BAL10_strategy_pass FX45_green_pass FX46_act_text_boss_branches FX47_sampleplay_bugs FX48_review_findings2 FX49_plan2_found_bugs BAL11_block_mult_rebalance FX52_map_preview_mismatch FX53_act_floor_label UIQ2_act_palettes_backgrounds UIQ3_effect_tiers UIQ5_typography_nonpixel_toggle UIQ6_status_intent_icons UIQ1_battle_hud_heat_strip UIQ4_meta_screens_polish UIQ7_followup_polish FX54_shop_input_consistency FX55_relic_fly_to_tray FX56_event_refs_info FX57_shop_hover_bottom_panel FX58_flame_badge_and_text_audit FX59_shop_upgrade_once_and_flicker FX60_hp_block_bar_colors FX61_conditional_face_sentence_colors FX62_reward_item_tag_overlap FX63_aoe_simultaneous_damage FX64_hit_fx_design FX65_hit_fx_implementation FX66_codex_coin_panel_uniform FX67_jackpot_zero_contradiction FX68_bad_vibe_term_unify FX69_glim_mult_13_repro FX70_species_passive_to_starter_relic VER1_overnight_verification FX71_starter_relic_text_trim FX72_minor_ui_flaws VER2_visual_review BAL12_remeasure_current INTRO1_lowpoly3d_intro_spike FX73_echo_single_clone SLOP2_reviewer_persona SLOP3_apply_reviewer_verdicts INTRO2_hand_chopsticks_lofi START1_starter_pool_8coins SLOP4_apply_approved_story SLOP5_two_approved_lines FX75_shop_jackpot_odds_visible FX76_jackpot_audit_adjust FX77_jackpot_lock_null_jinx_pouch_odds FX78_face_heat_text_mismatch FX79_mobile_odds_unify_bold FX80_moog_lore_shop_upgrade_notice FX80b_finish_verification FX81_cutscene_mushroom_floor_text INTRO4A_free_asset_review INTRO4B_persona_diagnosis FX82_heat_icon_unify CHAR2_glim_default_apply CHAR1_glim_protagonist_bible SAVE1_story_meta DP1_challenge_mode ST4_hide_ladder VER2b_visual_review_rest INTRO2B_global_lowres_levels INTRO3A_new_assets INTRO3B_c1_c4_acting INTRO3C_c7_c8_flatten_arrive INTRO3D_c5_c6_melt_tunnel INTRO3E_merge_rough_render FX74_pink_chip_stack_icon CONTI1_full_intro_storyboard DIFF1_heat_pressure SV2_pending_browser_verify STORY0_narrative_alignment SV1_pending_snapshot RS1_result_stats CX1_event_codex CUR1_house_chip_currency BUST1_bust_no_exception FX33_conditional_face_text FX34_tooltip_stacking FX35_upgrade_marks FX36_tooltip_font_scale FX37_relic_skip FX38_relic_card_text_fit FX39_final_boss_freeze FX40_relic_click_take BAL8_regression BAL9_curse_retune BAL7_safe_strategy"
HANDLED=/tmp/release_handled.txt; touch $HANDLED
GATE_FAILS=0
echo "[watch] 시작 $(date +%H:%M)  대상: $TASKS"
# 첫 릴리스는 INT1(세이브 마이그레이션·통합 점검)과 BAL8(난이도 급락 회귀 복구)이 끝난 뒤에만 — 진행 중인 사용자의 런이 깨지는 것을 막는다.
until [ -f .done/INT1_integration_prep ]; do sleep 30; done
echo "[watch] INT1 완료 확인 $(date +%H:%M) — 릴리스 시작 허용"
while true; do
  NEW=""
  for t in $TASKS; do
    [ -f .done/$t ] && ! grep -qx "$t" $HANDLED && NEW="$NEW $t"
  done
  if [ -n "$NEW" ]; then
    LABEL=$(echo $NEW | sed 's/_[a-z0-9_]*//g; s/ /+/g')
    echo "[watch] 신규 완료:$NEW → 릴리스 시도 ($LABEL)"
    bash tools/release.sh "$LABEL"
    RC=$?
    case $RC in
      0) for t in $NEW; do echo $t >> $HANDLED; done; GATE_FAILS=0; echo "[watch] 릴리스 성공: $LABEL";;
      2) GATE_FAILS=$((GATE_FAILS+1)); echo "[watch] 게이트 실패 #$GATE_FAILS (배포 안 함) — 15분 뒤 재시도"
         if [ $GATE_FAILS -ge 12 ]; then echo "[watch] 중단: 게이트가 3시간 연속 실패 — 수동 확인 필요"; exit 2; fi
         sleep 900; continue;;
      3) GATE_FAILS=$((GATE_FAILS+1)); echo "[watch] CI/푸시 실패(rc=3) #$GATE_FAILS (prod 반영 안 함) — 10분 뒤 재시도"
         if [ $GATE_FAILS -ge 12 ]; then echo "[watch] 중단: CI 연속 실패 — 수동 확인 필요"; exit 3; fi
         sleep 600; continue;;
      *) echo "[watch] 중단: 릴리스 rc=$RC (롤아웃/공개 스모크 문제) — 수동 확인 필요"; exit $RC;;
    esac
  fi
  ALLDONE=1; for t in $TASKS; do grep -qx "$t" $HANDLED || ALLDONE=0; done
  [ $ALLDONE = 1 ] && { echo "[watch] 모든 대상 작업 릴리스 완료"; exit 0; }
  sleep 60
done
