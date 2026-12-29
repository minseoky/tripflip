"""FX57: 상점 호버/선택 하단 설명창 캡처. usage: docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/fx57_shots.py [BASE] [pc|touch]"""
import sys
import time
from playwright.sync_api import sync_playwright

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://localhost:8353')
MODE = next((a for a in sys.argv[1:] if a in ('pc', 'touch')), 'pc')
TOUCH = MODE == 'touch'
page_js = open('/w/tools/ui_audit_page.js').read()
PT = 'touch' if TOUCH else 'mouse'
PTS = {'coin': (172 + 11 + 24, 54 + 40), 'coin2': (172 + 11 + 24 + 60, 54 + 40), 'relic': (538 + 45, 54 + 22), 'item': (170 + 74, 168 + 17)}


def ev(page, t, x, y, **kw):
    page.evaluate("([t, x, y, pt, kw]) => window.__tf.scenes.dispatchInput({ type: t, x, y, pointerType: pt, button: 0, ...kw })", [t, x, y, PT, kw])


def shot(page, name):
    time.sleep(0.5)
    page.screenshot(path=f'/w/out/fx57/{MODE}_{name}.png')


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
    if not TOUCH:
        shot(page, 'idle')
        for name in ('coin', 'coin2', 'relic', 'item'):
            ev(page, 'pointermove', *PTS[name]); shot(page, f'hover_{name}')
        ev(page, 'pointermove', 400, 300); shot(page, 'hover_off')
        ev(page, 'pointermove', *PTS['coin']); ev(page, 'pointerdown', *PTS['coin']); ev(page, 'pointerup', *PTS['coin'])
        ev(page, 'pointermove', *PTS['relic']); shot(page, 'selcoin_hover_relic')
        ev(page, 'pointermove', 400, 300); time.sleep(0.3); shot(page, 'selcoin_hoveroff')
        page.evaluate("() => window.__tfShift = 1")
        page.evaluate("async () => { const m = await import('/src/client/tipstate.js'); m.setShift(true); }")
        shot(page, 'selcoin_shift')
        page.evaluate("async () => { const m = await import('/src/client/tipstate.js'); m.setShift(false); }")
    else:
        for name in ('coin', 'relic', 'item'):
            ev(page, 'pointermove', *PTS[name]); ev(page, 'pointerdown', *PTS[name]); ev(page, 'pointerup', *PTS[name]); shot(page, f'tap_{name}')
        ev(page, 'pointermove', *PTS['coin']); ev(page, 'pointerdown', *PTS['coin']); ev(page, 'longpress', *PTS['coin']); shot(page, 'longpress_coin')
    g = page.evaluate("() => window.__tf.state.run.gold")
    print('gold', gold0, '->', g, 'OK' if g == gold0 else 'FAIL')
    br.close()
