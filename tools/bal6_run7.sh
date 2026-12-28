#!/bin/bash
# BAL6 S7: 대표 덱 16 원본 vs 55~70% 재구성, 정책 c,d × 20시드
cd "$(dirname "$0")/.."
for v in orig recomp; do
  node tools/bot/depth_audit_v2.mjs --deck @out/bal6/decks_$v.json --policies c,d --seeds 20 --workers 4 --label bal6_$v --out out/bal6/deck_$v.json > out/bal6/deck_$v.md 2> out/bal6/deck_$v.log
done
echo done > out/bal6/s7.done
