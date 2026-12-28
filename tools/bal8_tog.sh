#!/bin/bash
# BAL8 토글 실험 배치: tools/bal8_tog.sh <seeds> <policy> <seed0> 토글1 토글2 ...  (토글 = bal8_toggles.mjs 이름 또는 쉼표 조합; "base" = 토글 없음)
# 한 번에 하나씩 순차 실행, nice 15, workers 2. 결과 out/bal8/<policy><seeds>_<토글>.json
SEEDS="$1"; POL="$2"; SEED0="$3"; shift 3
cd /home/agent/work/tripflip || exit 1
for T in "$@"; do
  L="${POL}${SEEDS}_${T//,/+}"
  if [ "$T" = base ]; then unset BAL8_TOGGLE; else export BAL8_TOGGLE="$T"; fi
  nice -n 15 node tools/bot/depth_audit_v2.mjs --policies "$POL" --seeds "$SEEDS" --seed0 "$SEED0" --workers 2 --label "$L" --out "out/bal8/$L.json" > "out/bal8/$L.log" 2>&1
done
