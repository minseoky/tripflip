#!/usr/bin/env bash
# INTRO3E 러프 회차(렌더 뒤): 시트(개요 매 5 · 전환 컷 ±12 매 프레임 · 손 구간 매 프레임 확대 · C6 매 2 · C7–C8 매 프레임) → 지표(frame_metrics ①–⑪, lofi 재정의 포함)
# → 컷별 보라(C1–C6 intro3d_purple, C7–C8 seam_check 글림·바탕 제외) → ①② 축약(intro3c_metrics) → 단서 가독 ⑪.
# usage: bash tools/intro3d/intro3e_review.sh r1 [frames_dir=out/intro3/e/frames]
set -euo pipefail
cd "$(dirname "$0")/../.."
R="${1:?round}"; F="${2:-out/intro3/e/frames}"
D=out/intro3/e; V=$D/review/$R; TL=assets/intro3d/timeline_1500.json
NODE="node --import ./tools/intro3d/test/register.mjs"
mkdir -p $V
S="nice -n 19 python3 tools/intro3d/intro3e_sheet.py $F"
# 1. 시트
$S $V/overview.png --range 0-1499 --step 5 --cols 6 --per 30 --size 320x180 | tail -1
for b in 180 330 402 456 510 553 630 900 1110 1158 1182 1206 1230 1290 1380 1449; do
  $S $V/cut_$b.png --range $((b - 12))-$((b + 12)) --cols 5 --size 384x216 > /dev/null
done
$S $V/end_1475.png --range 1475-1499 --cols 5 --size 384x216 > /dev/null
$S $V/hand_c3.png --range 330-509 --cols 4 --per 24 --crop 160,0,640,270 | tail -1
$S $V/hand_c4.png --range 510-629 --cols 4 --per 24 --crop 160,40,640,310 | tail -1
$S $V/hand_c5.png --range 630-899 --cols 4 --per 24 --crop 160,90,640,360 | tail -1
$S $V/c6_every2.png --range 900-1109 --step 2 --cols 6 --per 30 --size 320x180 | tail -1
$S $V/c78_every1.png --range 1110-1499 --cols 6 --per 36 --size 320x180 | tail -1
# 2. 지표
$NODE tools/intro3d/clue_roi.mjs --timeline $TL --out $D/clue_roi.json > /dev/null
nice -n 19 python3 tools/intro3d/frame_metrics.py --frames $F --timeline $TL --tag e_$R --outdir $D --camera $D/camera_path.json --audit $D/deform_audit.json --range $D/deform_range.json \
  --rig $D/guard/rig_check.json --collision $D/guard/collision.json --silhouette $D/silhouette.json --clues $D/clue_roi.json > $D/frame_metrics_$R.log 2>&1 || echo "frame_metrics exit $?"
tail -3 $D/frame_metrics_$R.log
nice -n 19 python3 tools/intro3d/intro3c_metrics.py $F $TL 0 1499 > $D/metrics12_$R.json
python3 -c "import json; d=json.load(open('$D/metrics12_$R.json')); print('①', d['1_luma_unexcused'], '② pops', d['2_pop_unexcused'])"
nice -n 19 python3 tools/intro3d/intro3d_purple.py $F $D/purple_$R.json c1:0-179 c2:180-329 c3:330-509 c4:510-629 c5:630-899 c6:900-1109
nice -n 19 python3 tools/intro3d/seam_check.py --frames $F --range 1110-1499 --json $D/purple78_$R.json > /dev/null
python3 -c "import json; d=json.load(open('$D/purple78_$R.json'))['summary']; [print(k, {x: v[x] for x in v if x != 'glim_positions'}) for k, v in d.items()]"
