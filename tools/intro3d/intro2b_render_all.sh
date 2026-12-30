#!/usr/bin/env bash
# INTRO2B: 전역 저해상도 3단계 × 450프레임 렌더 → out/intro2b/frames_v{1,2,3}
set -euo pipefail
REPO="$(cd "$(dirname "$0")/../.." && pwd)"
i=0
for gh in 360 216 135; do
  i=$((i + 1))
  bash "$REPO/tools/intro3d/render.sh" --frames 0-449 --gh "$gh" --out "out/intro2b/frames_v$i" --timing "out/intro2b/timing_v$i.json"
done
