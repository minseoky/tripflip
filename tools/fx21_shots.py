"""FX21: 열기 배지 화면 캡처. usage(컨테이너): python3 tools/fx21_shots.py <pc|touch> [reduce] [only,ids]  → out/fx21/<mode>[_reduce]_<id>.png
PC=1280x720 마우스, touch=844x390 터치(가로). 상태는 tools/ui_audit_page.js 의 __ua 를 쓴다."""
import sys
import time
from playwright.sync_api import sync_playwright

mode = sys.argv[1] if len(sys.argv) > 1 else 'pc'
reduce_fx = 'reduce' in sys.argv[2:]
only = next((a.split(',') for a in sys.argv[2:] if a != 'reduce'), None)
touch = mode == 'touch'
vp = {'width': 844, 'height': 390} if touch else {'width': 1280, 'height': 720}
page_js = open('/w/tools/ui_audit_page.js').read()
tag = mode + ('_reduce' if reduce_fx else '')

STATES = [
    ('battle', "await __ua.node('combat', {}); await __ua.sleep(500);"),
    ('battle_heat', "await __ua.node('combat', {}); for (let i = 0; i < 30 && !__ua.tf().c1; i++) await __ua.sleep(200); const c1 = __ua.tf().c1; c1.setHeat(6); const h = c1.S.disp.hand[0]; c1.S.sel = h.inst; await __ua.sleep(600);"),
    ('battle_heat9', "await __ua.node('combat', {}); for (let i = 0; i < 30 && !__ua.tf().c1; i++) await __ua.sleep(200); const c1 = __ua.tf().c1; c1.setHeat(9); const h = c1.S.disp.hand[1]; c1.S.sel = h.inst; await __ua.sleep(600);"),
    ('shop', "await __ua.node('shop', {gold: 400});"),
    ('reward', "await __ua.node('combat', {}); __ua.tf().autoWin(); await __ua.sleep(900);"),
    ('codex', "__ua.tf().scenes.go('codex'); await __ua.sleep(700);"),
    ('coindetail', "await __ua.node('rest', {}); const c = __ua.tf().ctx.state.run.pouch.cards[0]; __ua.tf().scenes.push('coinDetail', {card: c}); await __ua.sleep(500);"),
    ('pouch', "await __ua.node('rest', {}); __ua.tf().scenes.push('pouchView', {}); await __ua.sleep(500);"),
    ('stats', "__ua.tf().scenes.go('stats'); await __ua.sleep(600);"),
    ('help', "__ua.tf().scenes.go('help'); await __ua.sleep(600);"),
]

with sync_playwright() as p:
    br = p.chromium.launch()
    ctx = br.new_context(viewport=vp, bypass_csp=True, has_touch=touch, is_mobile=touch, device_scale_factor=1)
    page = ctx.new_page()
    page.on('pageerror', lambda e: print('pageerror', str(e)[:300]))
    page.goto('http://127.0.0.1:8284/?debug=1')
    page.wait_for_function('() => window.__tfReady === true', timeout=30000)
    time.sleep(0.8)
    page.evaluate("(r) => window.__tf.state.patchSettings({ bgm: 0, sfx: 0, tutorialDone: true, tutorialHints: false, reduceFx: r })", reduce_fx)
    page.evaluate("() => window.__tf.scenes.go('login')")
    time.sleep(0.4)
    try:
        page.click('text=게스트로 시작', timeout=3000)
    except Exception:
        pass
    time.sleep(3)
    page.evaluate(page_js)
    page.evaluate('() => { window.__ua.rules = 2; }')
    for sid, js in STATES:
        if only and sid not in only:
            continue
        page.evaluate("async () => {" + js + "}")
        time.sleep(0.6)
        page.screenshot(path=f'/w/out/fx21/{tag}_{sid}.png')
        if sid.startswith('battle'):  # 손 코인 위 툴팁(호버) 한 장 더
            t = page.evaluate("() => window.__tf.tipTargets().filter((t) => /coin|hand/i.test(t.key)).slice(0, 2)")
            if t:
                r = t[0]
                page.evaluate("([x, y]) => window.__tf.scenes.dispatchInput({ type: 'pointermove', x, y, pointerType: 'mouse' })", [r['x'] + 4, r['y'] + 4])
                time.sleep(0.5)
                page.screenshot(path=f'/w/out/fx21/{tag}_{sid}_tip.png')
    br.close()
