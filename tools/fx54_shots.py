"""FX54: 상점 코인·유물·소모품 선택 상태 캡처 + 입력 검증. usage: docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/fx54_shots.py [BASE] [pc|touch]"""
import sys
import time
from playwright.sync_api import sync_playwright

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://localhost:8350')
MODE = next((a for a in sys.argv[1:] if a in ('pc', 'touch')), 'pc')
TOUCH = MODE == 'touch'
page_js = open('/w/tools/ui_audit_page.js').read()
PT = 'touch' if TOUCH else 'mouse'


def ev(page, t, x, y):
    page.evaluate("([t, x, y, pt]) => window.__tf.scenes.dispatchInput({ type: t, x, y, pointerType: pt, button: 0 })", [t, x, y, PT])


def tap(page, x, y):
    ev(page, 'pointermove', x, y); ev(page, 'pointerdown', x, y); ev(page, 'pointerup', x, y)
    time.sleep(0.5)


with sync_playwright() as p:
    br = p.chromium.launch()
    vp = {'width': 844, 'height': 390} if TOUCH else {'width': 1280, 'height': 720}
    ctx = br.new_context(viewport=vp, bypass_csp=True, has_touch=TOUCH)
    page = ctx.new_page()
    page.goto(f'{BASE}/?debug=1&rules=1')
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
    page.evaluate(page_js)
    page.evaluate("async () => { await __ua.node('shop', {gold: 400}); }")
    time.sleep(0.8)
    gold0 = page.evaluate("() => window.__tf.state.run.gold")
    for name, pts in (('coin', (172 + 11 + 24, 54 + 40)), ('relic', (538 + 45, 54 + 22)), ('item', (170 + 74, 168 + 17))):
        tap(page, *pts)
        tap(page, *pts)  # 같은 칸 두 번 눌러도 사지 않는다
        g = page.evaluate("() => window.__tf.state.run.gold")
        pinned = page.evaluate("() => (window.__tf.tipTargets ? window.__tf.tipTargets().length : -1)")
        print(name, 'gold', gold0, '->', g, 'OK' if g == gold0 else 'FAIL(구매됨)')
        page.screenshot(path=f'/w/out/fx54/{MODE}_{name}_selected.png')
    br.close()
