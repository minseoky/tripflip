"""CUR1: 정산 뒤 다음 턴 시작(손 보충 중 저주 자동 토스) 장면 캡처 — v2. 주머니를 저주 위주로 두어 2턴째에도 저주가 뽑히게 한다."""
import sys
import time
sys.path.insert(0, '/w/tools')
from playwright.sync_api import sync_playwright
import c1_lib as L

OUT = '/w/out/cur1'
with sync_playwright() as pw:
    b = pw.chromium.launch()
    ctx = b.new_context(viewport={'width': 1280, 'height': 720}, bypass_csp=True)
    page = ctx.new_page()
    c = L.C1(page)
    c.boot(rules=True)
    pouch = ['CUR_bad_vibe', 'CUR_lead_slug', 'CUR_bad_vibe', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_shell', 'BAS_shell', 'BAS_jab', 'BAS_shell']
    page.evaluate("() => { if (window.__tf.c1) delete window.__tf.c1; }")
    page.evaluate(L.START_JS, {'species': 'SP_glim', 'seed': 11, 'act': 1, 'kind': 'combat', 'pouch': pouch, 'hp': None, 'relics': None, 'enemies': None, 'touch': False})
    page.wait_for_function("() => window.__tf.c1", timeout=10000)
    c.wait_idle()
    print('turn1', page.evaluate("() => { const S = window.__tf.c1.S; return { hand: S.disp.hand.length, table: S.disp.table.length, turn: S.disp.turn }; }"))
    page.evaluate("() => window.__tf.c1.S.cashout()")
    # 적 턴 → 2턴 시작: 틱을 얼려 가며 캡처
    page.evaluate("() => window.__tf.c1.freeze()")
    n = 0
    for i in range(40):
        page.evaluate("() => window.__tf.c1.step(12)")
        st = page.evaluate("() => { const S = window.__tf.c1.S; return { hand: S.disp.hand.length, table: S.disp.table.length, turn: S.disp.turn, busy: S.dir.busy }; }")
        if st['turn'] >= 2:
            page.screenshot(path=f'{OUT}/mid_{n}.png')
            print(n, st)
            n += 1
            if n >= 6:
                break
    page.evaluate("() => window.__tf.c1.thaw()")
    print('errors', c.errors[:5])
    b.close()
