"""FX12 재현: pick 모드에서 하단 줄 코인에 호버/선택했을 때 화면(툴팁·패널이 버튼을 덮는지) 캡처.
usage: docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/fx12_repro.py [BASE] [prefix]"""
import sys
import time
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8262'
PRE = sys.argv[2] if len(sys.argv) > 2 else 'before'
page_js = open('/w/tools/ui_audit_page.js').read()
CASES = [
    ('forge', "await __ua.event('EV_forge_of_faces', 0, {gold: 200});"),
    ('merge', "await __ua.node('rest', {pouch: ['COIN_basic','COIN_basic','COIN_basic','COIN_basic','COIN_basic','COIN_basic','COIN_basic','COIN_basic','COIN_basic','COIN_basic','COIN_basic','COIN_basic']}); __ua.tf().act({type:'restChoice', option:'merge'}); await __ua.sleep(600);"),
]
with sync_playwright() as p:
    br = p.chromium.launch()
    for (W, H, touch) in [(1280, 720, False), (844, 390, True)]:
        ctx = br.new_context(viewport={'width': W, 'height': H}, has_touch=touch, is_mobile=touch, bypass_csp=True)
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
        for name, js in CASES[:1]:
            page.evaluate(f"async () => {{ {js} }}")
            time.sleep(0.8)
            print(name, page.evaluate('() => window.__ua.sceneInfo()'))
            cells = page.evaluate("() => { const c = window.__tf.scenes.current(); return c.scene.debugCells ? c.scene.debugCells() : null; }")
            print(len(cells or []), (cells or [])[-3:])
            page.screenshot(path=f'/w/out/fx12/{PRE}_{name}_{W}_0.png')
            r = page.evaluate('() => window.__ua.canvasRect()')
            k = r['w'] / 640
            for ci in (9, 6):
                c = cells[ci]
                px, py = r['x'] + c['x'] * k, r['y'] + c['y'] * k
                if touch:
                    page.touchscreen.tap(px, py)
                else:
                    page.mouse.move(px, py)
                    page.mouse.click(px, py)
                    page.mouse.move(px, py + 2)
                time.sleep(0.9)
                page.screenshot(path=f'/w/out/fx12/{PRE}_{name}_{W}_sel{ci}.png')
        ctx.close()
    br.close()
