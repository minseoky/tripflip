"""INTRO3D 컷별 보라/마젠타 비중(콘티 §2 보라 가드 ≤ 8 %): 프레임마다 seam_check.stats 의
  - pm_nobg   : trip32 최근접 분류에서 보라+마젠타(PAL 3–10·19–21) / 바탕(PAL 0–2) 제외 픽셀
  - hue_purple: 지각 보라(색상 255–330°, 채도 > 0.25, 명도 > 0.06) / 바탕 제외 픽셀
를 재고 컷별 평균·최대·8 % 초과 프레임 수를 낸다. 입력은 640×360 격자 기준(540p 는 최근접 확대).
usage: python3 tools/intro3d/intro3d_purple.py <frames_dir> <out.json> [c5:630-899 c6:900-1109 …]
"""
import sys, os, json
sys.path.insert(0, os.path.dirname(__file__))
from seam_check import load640, stats

fdir, outp = sys.argv[1], sys.argv[2]
cuts = sys.argv[3:] or ['c5:630-899', 'c6:900-1109']
res = {}
for c in cuts:
    name, rg = c.split(':')
    a, b = map(int, rg.split('-'))
    rows = []
    for f in range(a, b + 1):
        p = os.path.join(fdir, f'f_{f:04d}.png')
        if not os.path.exists(p):
            continue
        s = stats(load640(p), glim=False)
        rows.append((f, s['pm_nobg'], s['hue_purple'], s['luma']))
    if not rows:
        continue
    agg = lambda i: (round(100 * sum(r[i] for r in rows) / len(rows), 2), round(100 * max(r[i] for r in rows), 2), max(rows, key=lambda r: r[i])[0], sum(1 for r in rows if r[i] > 0.08))
    pm, hp = agg(1), agg(2)
    res[name] = {'frames': len(rows), 'trip32_pm_nobg': {'mean': pm[0], 'max': pm[1], 'max_frame': pm[2], 'over8': pm[3]},
                 'hue_purple': {'mean': hp[0], 'max': hp[1], 'max_frame': hp[2], 'over8': hp[3]},
                 'luma': {'min': round(min(r[3] for r in rows), 1), 'max': round(max(r[3] for r in rows), 1)},
                 'per_frame': [(r[0], round(100 * r[1], 2), round(100 * r[2], 2), round(r[3], 1)) for r in rows]}
json.dump(res, open(outp, 'w'), indent=0)
for k, v in res.items():
    print(k, 'trip32 pm', v['trip32_pm_nobg'], '| hue', v['hue_purple'], '| L', v['luma'])
