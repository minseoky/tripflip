#!/bin/bash
# BAL10: 덱 파일 한 벌 측정. 사용: tools/bot/bal10_deck.sh <덱 json> <출력 json> [시드수=60] [seed0=8100]
cd "$(dirname "$0")/../.." || exit 1
renice +12 $$ > /dev/null 2>&1
node tools/bot/depth_audit_v2.mjs --policies d --seeds "${3:-60}" --seed0 "${4:-8100}" --workers 3 --deck "@$1" --label bal10 --out "$2" > "${2%.json}.md" 2> "${2%.json}.log"
echo done > "${2%.json}.done"
