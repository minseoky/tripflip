"""K0 터치 검수: 모바일 가로(844×390) 에서 종족 선택의 코인을 길게 눌러 툴팁이 뜨는지, 탭으로 버튼이 눌리는지 확인한다.
사용: docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/touch_k0.py"""
import os
import sys
import time
from playwright.sync_api import sync_playwright

BASE = os.environ.get('BASE', 'http://localhost:8231')
OUT = '/w/out/k0' if os.path.isdir('/w') else os.path.abspath('out/k0')
fails = []

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 844, 'height': 390}, bypass_csp=True, has_touch=True, is_mobile=True)
    page = ctx.new_page()
    errs = []
    page.on('pageerror', lambda e: errs.append(str(e)))
    page.goto(f'{BASE}/?debug=1&rules=1')
    page.wait_for_function('() => window.__tfReady === true', timeout=20000)
    time.sleep(0.8)
    page.evaluate("() => window.__tf.scenes.go('speciesSelect')")
    time.sleep(0.8)
    vp = page.evaluate("() => { const r = document.getElementById('game').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }")

    def px(x, y):
        return vp[0] + (x + 0.5) * vp[2] / 640, vp[1] + (y + 0.5) * vp[3] / 360

    cdp = ctx.new_cdp_session(page)
    x, y = px(238, 262)  # 두 번째 코인
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x, 'y': y}]})
    time.sleep(0.7)
    page.screenshot(path=f'{OUT}/touch_longpress_tip.png')
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
    time.sleep(0.3)
    # 탭: 종족 카드(무그)
    page.touchscreen.tap(*px(165, 80))
    time.sleep(0.4)
    sel = page.evaluate("() => window.__tf.scenes.current().scene && true")
    page.screenshot(path=f'{OUT}/touch_after_tap.png')
    # 탭: 뒤로 → 허브
    page.touchscreen.tap(*px(44, 17))
    time.sleep(0.5)
    sc = page.evaluate('() => window.__tf.scene()')
    print('after back tap:', sc)
    if sc != 'hub':
        fails.append('뒤로 탭이 먹지 않음')
    print('errors', errs)
    b.close()
sys.exit(1 if fails or errs else 0)
