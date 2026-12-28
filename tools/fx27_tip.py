"""FX27 키워드 툴팁 캡처: 이벤트 선택지의 키워드 위로 마우스를 올린 화면 → out/fx27/tip_<이벤트>_pc.png"""
import sys
import time
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8298'
page_js = open('/w/tools/ui_audit_page.js').read()
with sync_playwright() as p:
    br = p.chromium.launch()
    ctx = br.new_context(viewport={'width': 1280, 'height': 720}, bypass_csp=True)
    page = ctx.new_page()
    page.goto(f'{BASE}/?debug=1')
    page.wait_for_function('() => window.__tfReady === true', timeout=90000)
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
    page.evaluate('(v) => { window.__ua.rules = v; }', 2)
    for eid, pos in (('EV_mirror_booth', (400, 120)), ('EV_overdue_notice', (330, 640))):
        page.evaluate(f"async () => {{ await __ua.event('{eid}', null, {{gold: 200}}); }}")
        time.sleep(2.5)
        for dx in (0, 6, -6):
            page.mouse.move(pos[0] + dx, pos[1] + dx)
            time.sleep(0.6)
        page.screenshot(path=f'/w/out/fx27/tip_{eid}_pc.png')
    br.close()
