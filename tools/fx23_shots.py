"""FX23 캡처: python3 tools/fx23_shots.py BASE  → out/fx23/*.png (갤러리: coins/hand/relics × PC/터치 844x390 × reduce on/off)"""
import os
import sys
import time
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8287'
ONLY = sys.argv[2] if len(sys.argv) > 2 else ''
OUT = '/w/out/fx23'
os.makedirs(OUT, exist_ok=True)
GAL = open('/w/tools/fx23_gallery.js').read()
CROPS = {'relics': [(8, 14, 232, 70), (324, 88, 160, 76), (8, 256, 160, 48)], 'coins': [(300, 190, 320, 170)]}
VPS = {'pc': (1280, 720), 'land': (844, 390)}

with sync_playwright() as p:
    b = p.chromium.launch()
    for vp, (w, h) in VPS.items():
        ctx = b.new_context(viewport={'width': w, 'height': h}, bypass_csp=True, has_touch=(vp == 'land'))
        pg = ctx.new_page()
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(f'{BASE}/?debug=1&rules=2')
        pg.wait_for_function('() => window.__tfReady === true', timeout=30000)
        time.sleep(0.8)
        pg.evaluate("() => { const s = window.__tf.state; s.patchSettings({ bgm: 0, sfx: 0, tutorialDone: true, tutorialHints: false }); }")
        for mode in ['coins', 'hand', 'relics']:
            for reduce in [False, True]:
                if ONLY and ONLY != mode:
                    continue
                r = pg.evaluate(GAL, {'mode': mode, 'reduce': reduce, 'frames': 50, 'hover': False})
                tag = f'{mode}_{vp}_{"reduce" if reduce else "live"}'
                pg.screenshot(path=f'{OUT}/{tag}.png')
                for ci, (cx, cy, cw, ch) in enumerate(CROPS.get(mode, [])):
                    if vp != 'pc':
                        continue
                    s = 1280 / cw
                    pg.evaluate("([x, y, s]) => { const c = document.getElementById('fx23cv'); c.style.transformOrigin = '0 0'; c.style.transform = `scale(${s}) translate(${-x}px, ${-y}px)`; c.style.width = '640px'; c.style.height = '360px'; }", [cx, cy, s])
                    pg.screenshot(path=f'{OUT}/{tag}_z{ci}.png')
                    pg.evaluate("() => { const c = document.getElementById('fx23cv'); c.style.transform = ''; c.style.width = '100vw'; c.style.height = '100vh'; }")
        print(vp, 'errors:', errs[:3])
        pg.close()
    b.close()
