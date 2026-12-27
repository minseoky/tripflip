"""PX3: 확장 팔레트 배경의 구역별 명도 통계(테스트 임계값을 정할 때·확인용).  python3 tools/px_zone_stats.py title"""
import os
import sys
import json
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "sprites", "bg"))
sys.path.insert(0, os.path.join(HERE, "sprites"))
import bglib as B  # noqa: E402
from test_bg import block_contrast  # noqa: E402

ZONES = {"title": {"logo": (26, 122, 160, 480), "menu": (180, 250, 150, 490), "floor": (270, 360, 150, 490)}}

slug = sys.argv[1]
d = os.path.join(HERE, "..", "assets", "bg")
m = json.load(open(os.path.join(d, "bg_%s.json" % slug), encoding="utf-8"))
L = B.lstar_rgb(B.composite_png(d, m))
for n, (y0, y1, x0, x1) in ZONES[slug].items():
    z = L[y0:y1, x0:x1]
    print(n, "median %.1f p90 %.1f contrast %.3f" % (np.median(z), np.percentile(z, 90), block_contrast(L, y0, y1, x0, x1)))
