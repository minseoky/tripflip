"""FX4: 도감 적 로어 쪽(DY-30) 캡처 — 보스·일반 적. 사용: docker run ... python3 tools/fx4_codex.py http://127.0.0.1:8254"""
import os
import sys
import time

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8254'
os.environ['BASE'] = BASE
sys.path.insert(0, '/w/tools')
from k2_lib import K2  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 1280, 'height': 720}, bypass_csp=True)
    page = ctx.new_page()
    k = K2(page)
    k.boot()
    page.evaluate("() => { const tf = window.__tf; tf.state.codex({ enemies: ['BOSS_slime_croupier', 'EN_gloop_twins', 'BOSS_the_house'] }); tf.scenes.go('codex'); }")
    time.sleep(0.8)
    ws = page.evaluate("() => window.__tf.widgets().map(w => ({ l: w.label, x: w.x, y: w.y, w: w.w, h: w.h }))")
    print(ws[:30])
    k.click(211, 48)
    time.sleep(0.5)
    page.screenshot(path='/w/out/fx4/codex_enemies.png')
    k.click(160, 20 + 0)
    for row_y in (125,):
        k.click(256, row_y)
        time.sleep(0.4)
        ws = page.evaluate("() => window.__tf.widgets().map(w => ({ l: w.label, x: w.x, y: w.y, w: w.w, h: w.h }))")
        lore = [w for w in ws if w['l'] and '로어' in w['l']]
        print(row_y, lore)
        if lore:
            k.click(lore[0]['x'] + 20, lore[0]['y'] + 8)
            time.sleep(0.5)
        page.screenshot(path=f'/w/out/fx4/codex_lore_{row_y}.png')
    b.close()
