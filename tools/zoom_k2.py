"""K2: 확대 캡처(out/k2/zoom_*.png). 전투를 준비(코인 몇 개 던지고 착지까지 진행)한 뒤 영역별로 확대한다.
사용: python3 tools/zoom_k2.py [species] [act] [kind] [tosses] [prefix]"""
import base64
import os
import sys
import time
from playwright.sync_api import sync_playwright
sys.path.insert(0, '/w/tools') if os.path.isdir('/w') else sys.path.insert(0, 'tools')
from k2_lib import K2, OUT  # noqa: E402

species = sys.argv[1] if len(sys.argv) > 1 else 'SP_glim'
act = int(sys.argv[2]) if len(sys.argv) > 2 else 1
kind = sys.argv[3] if len(sys.argv) > 3 else 'combat'
tosses = int(sys.argv[4]) if len(sys.argv) > 4 else 3
prefix = sys.argv[5] if len(sys.argv) > 5 else 'zoom'

PREP = """
({tosses}) => {
  const k = window.__tf.k2; const S = k.S;
  k.freeze();
  const guard = (fn, n) => { let i = 0; while (!fn() && i++ < n) k.step(1); };
  for (let i = 0; i < tosses; i++) { guard(() => S.canThrow(), 400); k.throwCoin(null, {}); }
  guard(() => S.canAct() || (S.dir.busy === false && S.flights.size === 0), 600);
  k.step(30);
}
"""
REGIONS = [
    ('hud', 0, 0, 640, 60, 2),
    ('table', 150, 120, 215, 120, 4),
    ('hand', 150, 268, 340, 80, 3),
    ('left', 0, 28, 170, 260, 3),
    ('enemy', 340, 56, 300, 200, 3),
    ('bottomR', 440, 250, 200, 110, 4),
]

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 1280, 'height': 720}, bypass_csp=True)
    page = ctx.new_page()
    k = K2(page)
    k.boot()
    k.start_battle(species, 7, act, kind)
    time.sleep(0.4)
    page.evaluate(PREP, {'tosses': tosses})
    for name, x, y, w, h, sc in REGIONS:
        k.crop(f'{prefix}_{name}', x, y, w, h, sc)
    print('done', k.errors[:5])
    b.close()
