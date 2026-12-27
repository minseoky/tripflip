"""FX12: 상점 서비스 버튼 위 툴팁 캡처(눈으로 확인). usage: python3 tools/fx12_shop_shot.py [BASE] [prefix] [--noavoid]"""
import sys
import time
from playwright.sync_api import sync_playwright

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://localhost:8262')
PRE = next((a for a in sys.argv[1:] if not a.startswith('http') and not a.startswith('--')), 'after')
QS = 'debug=1&rules=1&noavoid=1' if '--noavoid' in sys.argv else 'debug=1&rules=1'
page_js = open('/w/tools/ui_audit_page.js').read()
with sync_playwright() as p:
    br = p.chromium.launch()
    ctx = br.new_context(viewport={'width': 1280, 'height': 720}, bypass_csp=True)
    page = ctx.new_page()
    page.goto(f'{BASE}/?{QS}')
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
    t = page.evaluate("() => window.__tf.tipTargets().filter((t) => t.key.startsWith('svc'))")
    for i, r in enumerate(t[:2]):
        page.evaluate("([x, y]) => window.__tf.scenes.dispatchInput({ type: 'pointermove', x, y, pointerType: 'mouse' })", [r['x'] + 4, r['y'] + 4])
        time.sleep(0.5)
        page.screenshot(path=f'/w/out/fx12/{PRE}_shop_svc{i}.png')
    br.close()
