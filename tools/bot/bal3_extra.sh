#!/bin/bash
# BAL3: 보유/미보유 대조 — 시작 주머니에 코인 1장을 더한 d 런(시드 5000, 종족 6 × 60)을 코인마다 돈다.
# 사용: tools/bot/bal3_extra.sh <코인ID>...   결과 out/bal3/x_<ID>.{json,md}, 대조군은 out/bal3/ctrl5000.json
cd "$(dirname "$0")/../.." || exit 1
while pgrep -f "label ctrl5000" > /dev/null; do sleep 5; done # 대조군 측정이 끝날 때까지 대기
for c in "$@"; do
  node tools/bot/depth_audit_v2.mjs --policies d --seeds 60 --seed0 5000 --workers 4 --extra "$c" --label "x_$c" --out "out/bal3/x_$c.json" > "out/bal3/x_$c.md" 2> "out/bal3/x_$c.log"
done
