"""UIQ2: trip32 L* 표와 후보 링의 인접 ΔL*. usage: python3 tools/uiq2_lstar.py [i,j,k,...]"""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'sprites', 'bg'))
import bglib  # noqa: E402

if len(sys.argv) == 1:
    for i in range(32):
        print(i, '#%02x%02x%02x' % tuple(bglib.PAL[i]), round(float(bglib.LSTAR[i]), 1))
else:
    for arg in sys.argv[1:]:
        r = [int(v) for v in arg.split(',')]
        print(r, [round(float(bglib.LSTAR[i]), 1) for i in r], 'maxdl', round(bglib.max_adjacent_dl(r), 1))
