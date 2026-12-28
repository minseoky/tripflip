#!/bin/bash
# BAL6 S1/S2: 보정 ON/OFF × c,d × 6종족 × 30시드 (순차)
cd "$(dirname "$0")/.."
mkdir -p out/bal6
for m in on off; do
  node tools/bot/depth_audit_v2.mjs --jobbias $m --policies c,d --seeds 30 --workers 6 --label bal6_$m --out out/bal6/$m.json > out/bal6/$m.md 2> out/bal6/$m.log
done
echo done > out/bal6/s1.done
