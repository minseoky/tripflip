import sys
import time
sys.path.insert(0, '/w/tools')
from playwright.sync_api import sync_playwright
import c1_lib as L

with sync_playwright() as pw:
    b = pw.chromium.launch()
    ctx = b.new_context(viewport={'width': 1280, 'height': 720}, bypass_csp=True)
    page = ctx.new_page()
    c = L.C1(page)
    c.boot(rules=True)
    pouch = ['CUR_bad_vibe', 'CUR_lead_slug', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_shell', 'BAS_shell', 'BAS_jab']
    page.evaluate("() => { if (window.__tf.c1) delete window.__tf.c1; }")
    page.evaluate(L.START_JS, {'species': 'SP_glim', 'seed': 7, 'act': 1, 'kind': 'combat', 'pouch': pouch, 'hp': None, 'relics': None, 'enemies': None, 'touch': False})
    print(page.evaluate("""(h) => new Promise((res) => { const f = () => { if (window.__tf[h]) { window.__tf[h].freeze(); const S = window.__tf[h].S; res({busy: S.dir.busy, jobs: S.dir.jobs.length, res: S.resolving, hand: S.disp.hand.length, table: S.disp.table.length, tick: S.tick}); } else requestAnimationFrame(f); }; f(); })""", 'c1'))
    for i in range(6):
        page.evaluate("() => window.__tf.c1.step(10)")
        print(page.evaluate("() => { const S = window.__tf.c1.S; return {busy: S.dir.busy, hand: S.disp.hand.length, table: S.disp.table.length, tick: S.tick}; }"))
    b.close()
