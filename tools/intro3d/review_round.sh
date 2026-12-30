#!/usr/bin/env bash
# INTRO2 검토 회차 산출: 지표(+렌더 전 가드) → 개요·전환 시트 → 손·젓가락 매 프레임 확대 시트.
# usage: bash tools/intro3d/review_round.sh r1 [frames_dir=out/intro2/frames]
set -euo pipefail
TAG="${1:?tag}"
FR="${2:-out/intro2/frames}"
OUT="out/intro2/review/$TAG"
REG="--import ./tools/intro3d/test/register.mjs"
mkdir -p "$OUT"
node $REG tools/intro3d/rig_check.mjs > "$OUT/rig_check.txt" || true
node $REG tools/intro3d/collision_check.mjs > "$OUT/collision.txt" || true
python3 tools/intro3d/silhouette.py > "$OUT/silhouette.txt" || true
nice -n 19 python3 tools/intro3d/frame_metrics.py --frames "$FR" --tag "$TAG" > "$OUT/metrics.txt"
S="python3 tools/intro3d/review_sheets.py"
$S sheets --frames "$FR" --out "$OUT" > /dev/null
$S handsheet --frames "$FR" --hand R --range 120-209 --kind hand --name handR_s2 --out "$OUT" > /dev/null
$S handsheet --frames "$FR" --hand L --range 120-209 --kind hand --name handL_s2 --out "$OUT" > /dev/null
$S handsheet --frames "$FR" --hand R --range 196-256 --kind fingers --name handR_s3melt --out "$OUT" > /dev/null
$S handsheet --frames "$FR" --range 0-209 --kind ramen --name ramen --out "$OUT" > /dev/null
ls "$OUT" | wc -l
