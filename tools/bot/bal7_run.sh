#!/bin/bash
# BAL7: 정책 S/M/R(+d) 측정. 사용: bal7_run.sh <라벨> <정책들> <시드수> [추가 인자…]  (튜닝 변형은 --tuningfile)
cd "$(dirname "$0")/../.." || exit 1
mkdir -p out/bal7
label=$1; pol=$2; seeds=$3; shift 3
nice -n 10 node tools/bot/depth_audit_v2.mjs --policies "$pol" --seeds "$seeds" --seed0 9000 --workers 3 --label "$label" --out "out/bal7/$label.json" "$@" > "out/bal7/$label.md" 2> "out/bal7/$label.log"
echo done > "out/bal7/$label.done"
