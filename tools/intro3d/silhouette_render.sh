#!/usr/bin/env bash
# INTRO2 실루엣 렌더: timeline.silhouetteChecks 의 프레임(손별) + 정준 시점(양손 × 손등/손바닥, 'present' 포즈).
# usage: bash tools/intro3d/silhouette_render.sh [out=out/intro2/sil] [timeline=assets/intro3d/timeline_1500.json]  → 이어서 python3 tools/intro3d/silhouette.py --checks <같은 timeline>
# INTRO3E: 기본 대상은 1500 f 정본(timeline_1500.json)의 silhouetteChecks. INTRO2 스파이크 재현은 두 번째 인자 assets/intro3d/timeline.json(→ --spike 렌더).
set -euo pipefail
OUT="${1:-out/intro2/sil}"
TL="${2:-assets/intro3d/timeline_1500.json}"
SPIKE=""; [ "$TL" = "assets/intro3d/timeline.json" ] && SPIKE="--spike"
for hand in R L; do
  fr=$(python3 -c "import json;t=json.load(open('$TL'));print(','.join(str(f) for c in t['silhouetteChecks'] if c['hand']=='$hand' for f in c['frames']))")
  [ -n "$fr" ] && bash tools/intro3d/render.sh --out "$OUT" --timing '' --frames "$fr" --silhouette "$hand" --prefix "sil_${hand}_" $SPIKE | tail -1
done
for h in right left; do for v in dorsal palmar; do
  bash tools/intro3d/render.sh --out "$OUT" --timing '' --frames 0 --silhouette "canon:$h:$v:present" --prefix "canon_${h}_${v}_" | tail -1
done; done
# INTRO3A 대조군(silhouetteCanonicalExtra): 오른손 포즈별(봉지 포함 여부) — 파일 canonx_<pose>_<view>_<bag|nobag>_0000.png
python3 tools/intro3d/sil_extra_list.py | while read -r pose view bag; do
  bash tools/intro3d/render.sh --out "$OUT" --timing '' --frames 0 --silhouette "canon:right:$view:$pose:$bag" --prefix "canonx_${pose}_${view}_${bag}_" | tail -1
done
