"""INTRO3C 구간 시간 지표(frame_metrics.py ①·② 의 축약판 — 그 도구는 0프레임부터 전 프레임을 요구해 컷 구간 렌더에 못 씀).
① 평균 휘도 ΔL > 2.0, ② 프레임 차 MAD 가 이웃(±3) 중앙값의 2.5 배 & 1.2 초과 = 튐, 홀드 바이트 동일.
예외 = 해석 타임라인의 intendedSteps(frame·frames, +2 복귀)·intendedChanges(구간 안, 단조 또는 maxAbsDL 이하) — 이름과 함께 표에 남긴다.
입력은 640×360 격자 기준(1080p 칸 가운데 표본).
usage: python3 tools/intro3d/intro3c_metrics.py out/intro3/c/frames out/intro3/c/timeline_resolved.json 1110 1499 > out/intro3/c/metrics_c.json
"""
import sys, os, json, hashlib
import numpy as np
sys.path.insert(0, os.path.dirname(__file__))
from seam_check import load640, luma

fdir, tlp, a0, a1 = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
tl = json.load(open(tlp))
frames = list(range(a0, a1 + 1))
Y = {f: luma(load640(os.path.join(fdir, f'f_{f:04d}.png'))) for f in frames}
L = {f: float(Y[f].mean()) for f in frames}
mad = {f: float(np.abs(Y[f] - Y[f - 1]).mean()) for f in frames[1:]}

steps = {}
for s in tl.get('intendedSteps', []):
    for fr in s.get('frames', [s['frame']]):
        for d in (0, 1, 2):
            steps.setdefault(fr + d, s['name'])
# INTRO3D: 의도된 형광등 flicker(프레임과 복귀 +1·+2)도 예외 — 콘티 §4.3 예외 목록(C5 f·g·h). C7–C8 에는 flicker 가 없어 결과 불변
for fl in tl.get('flicker', []):
    for fr in fl['frames']:
        for d in (0, 1, 2):
            steps.setdefault(fr + d, fl['name'])
changes = [(c['name'], c['frames'][0], c['frames'][1], c.get('maxAbsDL')) for c in tl.get('intendedChanges', [])]


def change_of(f):
    for n, lo, hi, m in changes:
        if lo <= f <= hi + 1:
            return n, lo, hi, m
    return None


rows, bad_l, bad_p = [], [], []
for f in frames[1:]:
    dL = L[f] - L[f - 1]
    nb = [mad[g] for g in range(f - 3, f + 4) if g in mad and g != f]
    pop = mad[f] > 1.2 and nb and mad[f] > 2.5 * float(np.median(nb))
    exc = steps.get(f)
    ch = change_of(f)
    if not exc and ch:
        n, lo, hi, m = ch
        ds = [L[g] - L[g - 1] for g in range(max(lo, a0 + 1), min(hi + 1, a1) + 1)]
        mono = all(x >= -0.05 for x in ds) or all(x <= 0.05 for x in ds)
        if mono or (m is not None and abs(dL) <= m):
            exc = n
        elif m is not None and pop and abs(dL) <= m:
            exc = n
    r = {'frame': f, 'L': round(L[f], 2), 'dL': round(dL, 2), 'mad': round(mad[f], 3), 'pop': bool(pop), 'excused': exc}
    rows.append(r)
    if abs(dL) > 2.0 and not exc:
        bad_l.append(f)
    if pop and not exc:
        bad_p.append(f)
holds = tl.get('holdFrames', [])
hh = {f: hashlib.md5(open(os.path.join(fdir, f'f_{f:04d}.png'), 'rb').read()).hexdigest() for f in holds if a0 <= f <= a1}
out = {'range': [a0, a1], '1_luma_unexcused': bad_l, '2_pop_unexcused': bad_p,
       '1_luma_over_excused': [(r['frame'], r['dL'], r['excused']) for r in rows if abs(r['dL']) > 2 and r['excused']],
       '2_pop_excused': [(r['frame'], r['mad'], r['excused']) for r in rows if r['pop'] and r['excused']],
       'hold_frames_identical': len(set(hh.values())) <= 1, 'hold_frames': holds,
       'max_mad': max(mad.values()), 'rows': rows}
print(json.dumps(out, ensure_ascii=False, indent=1))
