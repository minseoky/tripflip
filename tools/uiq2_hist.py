"""UIQ2: 배경 레이어별 trip32 인덱스 분포(%). usage: python3 tools/uiq2_hist.py act1 act2 ..."""
import os
import sys
import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'sprites', 'bg'))
import bglib  # noqa: E402

for slug in sys.argv[1:]:
    for ly in ('far', 'mid', 'near'):
        p = 'assets/bg/bg_%s_%s.png' % (slug, ly)
        if not os.path.exists(p):
            continue
        a = bglib.load_layer(p)
        u, c = np.unique(a, return_counts=True)
        tot = a.size
        print(slug, ly, ' '.join('%d:%.1f' % (i, 100 * n / tot) for i, n in sorted(zip(u, c), key=lambda t: -t[1]) if n / tot > 0.003))
