"""FX25 디버그: 전투 시작 뒤 0.5초 시점의 손패·감독 상태(tooltip_audit battle_heat 가 손패 비어 실패하는 원인 확인용)."""
import sys
import time

sys.path.insert(0, '/w/tools')
from playwright.sync_api import sync_playwright
import c1_lib as L

with sync_playwright() as pw:
    b = pw.chromium.launch()
    page = b.new_context(viewport={'width': 1280, 'height': 720}, bypass_csp=True).new_page()
    c = L.C1(page)
    c.boot()
    page.evaluate("() => window.__tf.state.patchSettings({ tutorialDone: true })")
    page.evaluate("() => { if (window.__tf.c1) delete window.__tf.c1; }")
    r = page.evaluate(L.START_JS, {'species': 'SP_glim', 'seed': 7, 'act': 1, 'kind': 'combat', 'pouch': None, 'hp': None, 'relics': None, 'enemies': None, 'touch': False})
    for i in range(12):
        s = page.evaluate("() => { const c = window.__tf.c1; if (!c) return null; const S = c.S; return { tick: S.tick, hand: S.disp.hand.length, busy: S.dir.busy, jobs: S.dir.jobs.length, resolving: S.resolving, speaking: S.overlay.speaking, ex: !!(window.__tf.explain && window.__tf.explain.card && window.__tf.explain.card()) }; }")
        print(i, round(i * 0.25, 2), s, flush=True)
        time.sleep(0.25)
    b.close()
