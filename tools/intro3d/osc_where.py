"""디버그: 프레임 n 의 고주파 왕복(③) 최대 타일 위치(16×9 격자, 1080 좌표) 출력."""
import sys
import numpy as np
from PIL import Image
sys.path.insert(0, 'tools/intro3d')
from frame_metrics import luma, box_down, tile_hf
d = sys.argv[1]
for n in map(int, sys.argv[2].split(',')):
    h = [tile_hf(box_down(luma(np.asarray(Image.open(f'{d}/f_{k:04d}.png').convert('RGB')).astype(np.float32)), 2)) for k in (n - 1, n, n + 1)]
    d0, d1 = h[1] - h[0], h[2] - h[1]
    amp = np.where(d0 * d1 < 0, np.minimum(abs(d0), abs(d1)), 0) / (np.mean(h, 0) + 1)
    top = np.argsort(amp)[::-1][:3]
    print(n, [(int(t % 16) * 120, int(t // 16) * 120, round(float(amp[t]), 3)) for t in top])
