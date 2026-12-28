"""FX29b 디버그: 규칙 버전·종족 선택 콘텐츠 확인."""
import sys
import time
from playwright.sync_api import sync_playwright

BASE = 'http://localhost:8303'
with sync_playwright() as p:
    br = p.chromium.launch()
    ctx = br.new_context(viewport={'width': 1280, 'height': 720}, bypass_csp=True)
    page = ctx.new_page()
    page.goto(BASE + '/?debug=1')
    page.wait_for_function('() => window.__tfReady === true', timeout=30000)
    time.sleep(1)
    page.evaluate("() => window.__tf.scenes.go('login')")
    time.sleep(0.5)
    try:
        page.click('text=게스트로 시작', timeout=3000)
    except Exception:
        pass
    time.sleep(3)
    print(page.evaluate("async () => { const r = await import('/src/client/rules.js'); const c = window.__tf.ctx; return { v: r.pickRulesVersion(c), has: r.hasV2(), c2: !!c.contentV2, flag: c.rulesFlag, set: c.state.settings.rulesVersion }; }"))
    page.evaluate("() => window.__tf.scenes.go('speciesSelect')")
    time.sleep(1)
    page.screenshot(path='/w/out/fx29b/dbg_species.png')
    br.close()
