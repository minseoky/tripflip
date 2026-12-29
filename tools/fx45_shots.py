"""FX45: 감사 상태 캡처. usage: python3 tools/fx45_shots.py BASE <state-id|js:코드> <WxH> <tag> [--hover N] [--tipsize large]
state-id 는 tools/ui_audit_states_v2.json 의 id, 'js:' 로 시작하면 코드를 그대로 쓴다. 결과 out/fx45/<tag>_<WxH>_{idle,hN}.png"""
import json
import os
import sys
import time
from playwright.sync_api import sync_playwright

ROOT = '/w' if os.path.isdir('/w') else os.path.abspath('.')
base, sid, res, tag = sys.argv[1:5]
hover = int(sys.argv[sys.argv.index('--hover') + 1]) if '--hover' in sys.argv else 0
tipsize = sys.argv[sys.argv.index('--tipsize') + 1] if '--tipsize' in sys.argv else ''
W, H = (int(v) for v in res.split('x'))
touch = W < 900
if sid.startswith('js:'):
    js = sid[3:]
else:
    js = next(s['js'] for s in json.load(open(f'{ROOT}/tools/ui_audit_states_v2.json'))['states'] if s['id'] == sid)
os.makedirs(f'{ROOT}/out/fx45', exist_ok=True)
with sync_playwright() as p:
    br = p.chromium.launch()
    ctx = br.new_context(viewport={'width': W, 'height': H}, has_touch=touch, is_mobile=touch, bypass_csp=True)
    page = ctx.new_page()
    errs = []
    page.on('pageerror', lambda e: errs.append(str(e)))
    page.goto(f'{base}/?debug=1' + (f'&tipsize={tipsize}' if tipsize else ''))
    page.wait_for_function('() => window.__tfReady === true', timeout=30000)
    time.sleep(0.8)
    page.evaluate("() => window.__tf.state.patchSettings({ bgm: 0, sfx: 0, tutorialDone: true, tutorialHints: false })")
    page.evaluate("() => window.__tf.scenes.go('login')")
    time.sleep(0.4)
    try:
        page.click('text=게스트로 시작', timeout=3000)
    except Exception:
        pass
    time.sleep(3)
    page.evaluate(open(f'{ROOT}/tools/ui_audit_page.js').read())
    page.evaluate('() => { window.__ua.rules = 2; }')
    page.evaluate('async () => {' + js + '}')
    time.sleep(0.8)
    page.screenshot(path=f'{ROOT}/out/fx45/{tag}_{res}_idle.png')
    cells = page.evaluate("() => { const c = window.__tf.scenes.current(); return c && c.scene.debugCells ? c.scene.debugCells() : []; }")
    print('cells', len(cells))
    cr = page.evaluate('() => window.__ua.canvasRect()')
    for i, c in enumerate(cells[:hover]):
        px, py = cr['x'] + (c['x'] + 0.5) * cr['w'] / 640, cr['y'] + (c['y'] + 0.5) * cr['h'] / 360
        if touch:
            page.touchscreen.tap(px, py)
        else:
            page.mouse.move(px, py)
        time.sleep(0.7)
        page.screenshot(path=f'{ROOT}/out/fx45/{tag}_{res}_h{i}.png')
    print('errors', errs[:5])
    br.close()
