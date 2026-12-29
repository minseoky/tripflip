#!/bin/bash
# DIFF1: 변형 측정 — 사용: tools/diff1_run.sh <라벨> '<변형 JSON>' [정책=d] [시드=30] [seed0=9000]
# 한 번에 하나만 돌린다(renice +12). 결과 out/diff1/<라벨>.json, 로그 .log
cd "$(dirname "$0")/.." || exit 2
L="$1"; O="${2:-{\}}"; P="${3:-d}"; N="${4:-30}"; S0="${5:-9000}"
mkdir -p out/diff1
node tools/diff1_variant.mjs "out/diff1/t_$L.json" "$O" || exit 2
nice -n 12 node tools/bot/depth_audit_v2.mjs --policies "$P" --seeds "$N" --seed0 "$S0" --chunk 4 --workers 2 --tuningfile "out/diff1/t_$L.json" --label "$L" --out "out/diff1/$L.json" > "out/diff1/$L.log" 2>&1
