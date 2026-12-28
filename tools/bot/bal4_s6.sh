#!/bin/bash
# BAL4 S6: 저주 유물 1개 시작 보유 × 6종족 × 정책 c(60시드) + d(20시드). 결과 out/bal4/s6/<ID>_<정책>.json (대조는 s12 base)
cd "$(dirname "$0")/../.." || exit 1
mkdir -p out/bal4/s6
for r in REL_lead_boots REL_dull_dial REL_tight_glove REL_rip_off_tag REL_oily_rag REL_leaky_canteen REL_thin_shell REL_blocked_slot REL_tax_stamp; do
  [ -f out/bal4/s6/${r}_c.json ] || node tools/bot/depth_audit_v2.mjs --policies c --seeds 60 --seed0 7000 --workers 4 --relic $r --label $r --out out/bal4/s6/${r}_c.json > out/bal4/s6/${r}_c.md 2> out/bal4/s6/${r}_c.log
done
echo done > out/bal4/s6/done.txt
