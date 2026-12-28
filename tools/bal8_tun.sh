#!/bin/bash
# BAL8: 튜닝 후보 측정 배치 — tools/bal8_tun.sh <seeds> <policy> <seed0> 라벨1 라벨2 ... (out/bal8/tun_<라벨>.json, bal8_mktuning.mjs 로 만든다)
SEEDS="$1"; POL="$2"; SEED0="$3"; shift 3
cd /home/agent/work/tripflip || exit 1
for T in "$@"; do
  L="${POL}${SEEDS}_s${SEED0}_$T"
  nice -n 15 node tools/bot/depth_audit_v2.mjs --policies "$POL" --seeds "$SEEDS" --seed0 "$SEED0" --workers 2 --tuningfile "out/bal8/tun_$T.json" --label "$L" --out "out/bal8/$L.json" > "out/bal8/$L.log" 2>&1
done
