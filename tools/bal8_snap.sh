#!/bin/bash
# BAL8 이분 탐색: 스냅샷(워크트리)마다 같은 설정으로 d 클리어율 측정. 사용: tools/bal8_snap.sh <워크트리 디렉터리 or .> <라벨> [seeds] [policies]
set -u
WT="$1"; LABEL="$2"; SEEDS="${3:-10}"; POL="${4:-d}"
ROOT=/home/agent/work/tripflip
mkdir -p "$ROOT/out/bal8"
cd "$WT" || exit 1
nice -n 15 node tools/bot/depth_audit_v2.mjs --policies "$POL" --seeds "$SEEDS" --workers 2 --label "$LABEL" --out "$ROOT/out/bal8/$LABEL.json" > "$ROOT/out/bal8/$LABEL.log" 2>&1
