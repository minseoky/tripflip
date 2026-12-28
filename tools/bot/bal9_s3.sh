#!/bin/bash
# BAL9 S3: 저주 메인 덱 4 · 저주 뺀 대조 · 글림/지지 공통형 · 비저주 덱 · 시작 주머니 대조. 정책 d × 30시드(8000~).
# 사용: OUT=out/bal9/before tools/bot/bal9_s3.sh   (BAL4 와 같은 시드·덱)
cd "$(dirname "$0")/../.." || exit 1
OUT=${OUT:-out/bal9/before}
node tools/bot/bal9_decks.mjs
mkdir -p "$OUT"
for n in curse nocurse variants noncurse; do
  [ -f "$OUT/$n.json" ] && continue
  node tools/bot/depth_audit_v2.mjs --policies d --seeds ${SEEDS:-30} --seed0 8000 --workers ${W:-2} --deck @out/bal9/decks/$n.json --label bal9_$n --out "$OUT/$n.json" > "$OUT/$n.md" 2> "$OUT/$n.log"
done
[ -f "$OUT/ctrl.json" ] || node tools/bot/depth_audit_v2.mjs --policies d --seeds ${SEEDS:-30} --seed0 8000 --workers ${W:-2} --label bal9_ctrl --out "$OUT/ctrl.json" > "$OUT/ctrl.md" 2> "$OUT/ctrl.log"
echo done > "$OUT/done.txt"
