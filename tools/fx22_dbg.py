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
    c.start_battle(seed=7, pouch=['CUR_mimic_mold', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_shell'])
    c.wait_idle()
    time.sleep(1)
    print(page.evaluate("() => { const S = window.__tf.c1.S; return S.disp.hand.map((h) => [h.inst, h.id, JSON.stringify(S.handInfo(h.inst))]); }"))
    print(page.evaluate("() => window.__tf.c1.S.sel"))
    rc = c.rects()
    cur = rc['hand'][0]
    print(cur)
    c.click(cur['cx'], cur['cy'])
    print('sel', page.evaluate("() => window.__tf.c1.S.sel"))
    page.screenshot(path='/w/out/fx22/dbg.png')
    b.close()
