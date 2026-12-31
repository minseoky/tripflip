#!/usr/bin/env bash
# INTRO3D 검토 회차 한 번(C5–C6 630–1109): 생성기 → 해석본 → 가드(관절·충돌·실루엣) → 540p 렌더(600–1115, 감사·카메라) → 시트(C5 매 프레임 손 확대·C6 매 2프레임·경계) → 지표(①② 축약)·보라 표.
# usage: bash tools/intro3d/intro3d_round.sh r2
set -euo pipefail
cd "$(dirname "$0")/../.."
R="${1:?round name}"
D=out/intro3/d
NODE="node --import ./tools/intro3d/test/register.mjs"
$NODE tools/intro3d/intro3d_build.mjs | grep -E '"joint|lofiSteps' -A0 || true
$NODE tools/intro3d/resolve_timeline.mjs --out $D/timeline_resolved.json > /dev/null
mkdir -p $D/guard $D/sil $D/review/$R $D/frames
$NODE tools/intro3d/rig_check.mjs --timeline $D/timeline_resolved.json --frames 600-1109 --out $D/guard/rig_check.json | head -2 | tail -1
nice -n 19 $NODE tools/intro3d/collision_check.mjs --timeline $D/timeline_resolved.json --frames 600-1109 --out $D/guard/collision.json | cut -c1-80 || true
bash tools/intro3d/render.sh --out $D/sil --timing '' --frames 629,640,660,680 --silhouette R --prefix sil_R_ | tail -1
python3 tools/intro3d/silhouette.py --dir $D/sil --checks $D/timeline_resolved.json --out $D/silhouette.json | python3 -c "import json,sys; d=json.load(sys.stdin); print('silhouette fails(mine)', [f for f in d['fails'] if f.get('why')!='missing'], d['counts'])"
rm -f $D/frames/f_*.png
bash tools/intro3d/render.sh --w 960 --h 540 --frames 600-1115 --out $D/frames --audit --camera --auxdir $D --timing $D/render_timing.json | tail -1
S="nice -n 19 python3 tools/intro3d/intro3c_sheet.py"
$S $D/frames $D/review/$R/c5_hand.png --cols 6 --per 30 --range 630-899 --crop 280,110,640,360 | tail -1
$S $D/frames $D/review/$R/c5_full_every5.png --cols 6 --per 30 --step 5 --range 630-899 | tail -1
$S $D/frames $D/review/$R/c6_every2.png --cols 7 --per 35 --step 2 --range 900-1109 | tail -1
$S $D/frames $D/review/$R/seam_c4c5.png --cols 6 --range 620-641 | tail -1
$S $D/frames $D/review/$R/seam_c5c6.png --cols 6 --range 890-911 | tail -1
$S $D/frames $D/review/$R/seam_c6c7.png --cols 6 --range 1098-1115 | tail -1
$S $D/frames $D/review/$R/lofi_ramp.png --cols 6 --range 628-663 | tail -1
nice -n 19 python3 tools/intro3d/intro3c_metrics.py $D/frames $D/timeline_resolved.json 601 1115 > $D/metrics_$R.json
python3 -c "import json; d=json.load(open('$D/metrics_$R.json')); print('metrics ①', d['1_luma_unexcused'], '② pops', d['2_pop_unexcused'])"
nice -n 19 python3 tools/intro3d/intro3d_purple.py $D/frames $D/purple_$R.json c4:600-629 c5:630-899 c6:900-1109 c7:1110-1115
python3 -c "import json; a=json.load(open('$D/deform_audit.json')); h=[r for r in a if r.get('hand') and 630<=r['frame']<=899]; print('audit ⑥ maxRatio', max(r['maxRatio'] for r in h), 'nan', sum(r['nan'] for r in h), 'maxAxisDist', max(r['maxAxisDist'] for r in h))"
