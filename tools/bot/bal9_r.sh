#!/bin/bash
# BAL9 조정 후 재측정: 저주 메인 4덱 + 공통형 변형(+ 인자 2 가 all 이면 저주 뺌도). 사용: tools/bot/bal9_r.sh <출력 디렉터리> [all]
cd "$(dirname "$0")/../.." || exit 1
OUT=$1
mkdir -p "$OUT"
node tools/bot/bal9_decks.mjs
LIST="curse variants"
[ "$2" = all ] && LIST="curse nocurse variants"
for n in $LIST; do
  [ -f "$OUT/$n.json" ] && continue
  node tools/bot/depth_audit_v2.mjs --policies d --seeds 30 --seed0 8000 --workers 3 --deck @out/bal9/decks/$n.json --label bal9_$n --out "$OUT/$n.json" > "$OUT/$n.md" 2> "$OUT/$n.log"
done
echo done > "$OUT/done.txt"
