#!/bin/bash
# BAL4 S1/S2: 저주 0/1/2장 단독 EV. 결과 out/bal4/s12/<이름>_<모드>.json
# 사용: tools/bot/bal4_s12.sh [cheap|d]   cheap = a,c0,c × 60시드, d = d × 20시드
cd "$(dirname "$0")/../.." || exit 1
mkdir -p out/bal4/s12
MODE=${1:-cheap}
if [ "$MODE" = cheap ]; then POL=a,c0,c; SEEDS=60; else POL=d; SEEDS=20; fi
CURSES=(CUR_lead_slug CUR_bad_vibe CUR_hot_coal CUR_mimic_mold CUR_moth_hole CUR_tab_ledger CUR_late_fee CUR_leech_seal CUR_mold_spread CUR_gnaw_interest CUR_ominous_clap CUR_ash_pile CUR_salt_wound CUR_double_bill CUR_rust_lock CUR_wet_fuse CUR_staring_eye CUR_shadow_debt)
run() { # 이름 extra
  local out="out/bal4/s12/${1}_${MODE}.json"
  [ -f "$out" ] && return
  if [ -n "$2" ]; then X="--extra $2"; else X=""; fi
  node tools/bot/depth_audit_v2.mjs --policies $POL --seeds $SEEDS --seed0 7000 --workers 4 $X --label "$1" --out "$out" > "out/bal4/s12/${1}_${MODE}.md" 2> "out/bal4/s12/${1}_${MODE}.log"
}
run base ""
for c in "${CURSES[@]}"; do run "$c" "$c"; done
for j in 0 1 2 3 4 5 6 7 8; do
  a=${CURSES[$j]}; b=${CURSES[$(( (j+9) % 18 ))]}
  run "pair_${a#CUR_}+${b#CUR_}" "$a,$b"
done
echo done > "out/bal4/s12/done_${MODE}.txt"
