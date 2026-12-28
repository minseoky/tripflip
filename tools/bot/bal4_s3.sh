#!/bin/bash
# BAL4 S3/S4: 저주 메인 덱 4 · 저주 뺀 대조 · 글림/지지 공통형 · 비저주 덱 11 · 시작 주머니 대조. 정책 c,d × 30시드(8000~).
cd "$(dirname "$0")/../.." || exit 1
node tools/bot/bal4_decks.mjs
mkdir -p out/bal4/s3
for n in curse nocurse variants noncurse; do
  [ -f out/bal4/s3/$n.json ] && continue
  node tools/bot/depth_audit_v2.mjs --policies c,d --seeds 30 --seed0 8000 --workers ${W:-2} --deck @out/bal4/decks/$n.json --label bal4_$n --out out/bal4/s3/$n.json > out/bal4/s3/$n.md 2> out/bal4/s3/$n.log
done
[ -f out/bal4/s3/ctrl.json ] || node tools/bot/depth_audit_v2.mjs --policies c,d --seeds 30 --seed0 8000 --workers ${W:-2} --label bal4_ctrl --out out/bal4/s3/ctrl.json > out/bal4/s3/ctrl.md 2> out/bal4/s3/ctrl.log
echo done > out/bal4/s3/done.txt
