#!/bin/bash
# BAL11: 변형 측정 — 사용: tools/bal11_run.sh <라벨> '<constants JSON>' [정책=d,S,M,R] [시드=30] [seed0=9000]
cd "$(dirname "$0")/.." || exit 2
L="$1"; O="$2"; P="${3:-d,S,M,R}"; N="${4:-30}"; S0="${5:-9000}"
mkdir -p out/bal11
node tools/bal11_variant.mjs "out/bal11/t_$L.json" "$O" || exit 2
nice -n 12 node tools/bot/depth_audit_v2.mjs --policies "$P" --seeds "$N" --seed0 "$S0" --chunk 4 --workers 2 --tuningfile "out/bal11/t_$L.json" --label "$L" --out "out/bal11/$L.json" > "out/bal11/$L.log" 2>&1
