#!/usr/bin/env bash
# INTRO3E: 1500 f 전체 지표(frame_metrics ①–⑪, lofi·전역 저해상도 재정의 포함)만 다시 돌리고 요약을 찍는다.
# usage: bash tools/intro3d/intro3e_metrics.sh <tag> [frames_dir=out/intro3/e/frames]
set -euo pipefail
cd "$(dirname "$0")/../.."
T="${1:?tag}"; F="${2:-out/intro3/e/frames}"; D=out/intro3/e
nice -n 19 python3 tools/intro3d/frame_metrics.py --frames "$F" --timeline assets/intro3d/timeline_1500.json --tag "e_$T" --outdir $D \
  --camera $D/camera_path.json --audit $D/deform_audit.json --range $D/deform_range.json \
  --rig $D/guard/rig_check.json --collision $D/guard/collision.json --silhouette $D/silhouette.json --clues $D/clue_roi.json > "$D/frame_metrics_$T.log" 2>&1
python3 - "$D/metrics_e_$T.json" <<'EOF'
import json, sys
d = json.load(open(sys.argv[1]))
print('total', d['violations_total'])
print('① unexcused', d['1_luma_delta']['unexcused'])
print('② pops', d['2_mad']['pop_unexcused'], 'static_jitter', d['2_mad']['static_jitter'][:5], 'hold', d['2_mad']['hold_frames_identical'])
o = d['3_hf_oscillation']; print('③ unexcused', len(o['unexcused']), o['unexcused'][:30], 'informational', len(o['lofi_informational_judged_by_9']))
print('④', d['4_banding']['frames_with_banded_tiles'][:10])
print('⑤ accel', d['5_camera']['accel_jumps'][:5], 'overshoot', d['5_camera']['track_overshoot'][:5])
print('⑥', {k: v for k, v in d['6_deform']['audit'].items()})
print('⑦', d['7_cuts'])
n = d['8_noise_budget']; print('⑧', n['violations'], 'palette dither info', len(n['palette_dither_informational']))
w = d['9_wobble']; print('⑨', len(w['violations']), w['violations'][:30], 'tiles', w['tiles_compared'], 'max', w['max'], 'rev1', w['reversals_1px'])
g = d['10_guards']; print('⑩ joint', g['joint_violations'], 'collision', g['collision_violations'], 'silhouette', g['silhouette_checked'], g['silhouette_failed'])
print('⑪', {k: {kk: vv for kk, vv in v.items() if kk != 'series'} for k, v in d['11_clue_legibility'].items()})
EOF
