#!/bin/bash
# BAL6 S7(정책 c, 20시드) + S1 추가 시드(정책 c, 시드 2000~2089) — d 는 덱당 시간이 길어 S1 본 측정(30시드)만 쓴다
cd "$(dirname "$0")/.."
for v in orig recomp; do
  node tools/bot/depth_audit_v2.mjs --deck @out/bal6/decks_$v.json --policies c --seeds 20 --workers 4 --label bal6_$v --out out/bal6/deck_$v.json > out/bal6/deck_$v.md 2> out/bal6/deck_$v.log
done
for m in on off; do
  node tools/bot/depth_audit_v2.mjs --jobbias $m --policies c --seeds 90 --seed0 2000 --workers 4 --label bal6x_$m --out out/bal6/x_$m.json > out/bal6/x_$m.md 2> out/bal6/x_$m.log
done
echo done > out/bal6/s7.done
