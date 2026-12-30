"""probe_culprit 결과에서 영역 x,y,w,h 차이가 큰 물체 순으로 출력."""
import glob, os, sys
import numpy as np
from PIL import Image
x, y, w, h = map(int, sys.argv[1].split(','))
L = lambda f: np.asarray(Image.open(f).convert('L'), dtype=np.float32)[y:y+h, x:x+w]
base = L('out/intro1/probe/_base.png')
res = sorted(((np.abs(L(f) - base).max(), os.path.basename(f)) for f in glob.glob('out/intro1/probe/*.png') if '_base' not in f), reverse=True)
for d, f in res[:8]: print(f'{f:24s} {d:.1f}')
