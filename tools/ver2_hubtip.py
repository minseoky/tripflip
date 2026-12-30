"""VER2: 허브 팁(배드 바이브) 호버 툴팁 캡처. usage: python3 tools/ver2_hubtip.py BASE pc|touch → out/ver2/hubtip_<mode>_*.png"""
import sys
import time
sys.path.insert(0, '/w/tools')
from playwright.sync_api import sync_playwright
from fx41_lib import S

BASE = next(a for a in sys.argv[1:] if a.startswith('http'))
MODE = next((a for a in sys.argv[1:] if a in ('pc', 'touch')), 'pc')
touch = MODE == 'touch'
W, H = (844, 390) if touch else (1280, 720)
with sync_playwright() as pw:
    br = pw.chromium.launch()
    ctx = br.new_context(viewport={'width': W, 'height': H}, has_touch=touch, is_mobile=touch, bypass_csp=True)
    ctx.add_init_script("(() => { const r = Date.now.bind(Date); Date.now = () => 480000 + (r() % 60000); })()")
    page = ctx.new_page()
    s = S(page, touch, BASE, '/w/out/ver2', f'hubtip_{MODE}')
    s.boot()
    page.evaluate("() => window.__tf.scenes.go('hub')")
    time.sleep(1.5)
    s.shot(f'hubtip_{MODE}_idle')
    for x in (262, 285, 310):
        if touch:
            px, py = s.pt(x, 346)
            page.touchscreen.tap(px, py)
        else:
            s.move(x, 346, 0.6)
    time.sleep(0.5)
    s.shot(f'hubtip_{MODE}_hover')
    print('tips', page.evaluate("() => (window.__tf.tipDrawn || []).slice(-3)"))
    print('errors', s.errs[:3])
    br.close()
