"""rig_check.json 에서 샷·손별 화면 사실(손바닥 x 범위·엄지 방향·손등·팔 들어오는 쪽)을 모아 보여 준다 — SCENARIO.md·timeline shots[].hands 를 정할 때 참고.
usage: python3 tools/intro3d/scenario_facts.py [out/intro2/rig_check.json]"""
import json, sys
from collections import Counter, defaultdict

d = json.load(open(sys.argv[1] if len(sys.argv) > 1 else 'out/intro2/rig_check.json'))
tl = json.load(open('assets/intro3d/timeline.json'))
agg = defaultdict(list)
for r in d['frames']:
    shot = next(s['id'] for s in tl['shots'] if s['start'] <= r['f'] <= s['end'])
    for k, h in r['hands'].items():
        if h['in_view_frac'] < 0.5:
            continue
        below = h['elbow_px'][1] > 1080
        left = h['elbow_px'][0] < h['palm_px'][0]
        frm = ('bottom-' if below else '') + ('left' if left else 'right')
        agg[(shot, k)].append((r['f'], h['palm_px'][0] / 1920, h['thumb_dir'], h['dorsal_to_camera'] > 0, frm))
for (shot, k), v in agg.items():
    xs = [a[1] for a in v]
    print(shot, k, 'frames', v[0][0], '-', v[-1][0], 'palmX', round(min(xs), 3), round(max(xs), 3),
          'thumb', dict(Counter(a[2] for a in v)), 'dorsal', dict(Counter(a[3] for a in v)), 'arm', dict(Counter(a[4] for a in v)))
