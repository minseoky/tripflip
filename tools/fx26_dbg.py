import os, sys, time
sys.path.insert(0, '/w/tools')
import c1_lib
from c1_lib import C1
from playwright.sync_api import sync_playwright
c1_lib.BASE = 'http://localhost:8292'
JS = "() => ({ keys: Object.keys(window.__tf.ctx.raw2 || {}), sch: !!(window.__tf.ctx.raw2 && window.__tf.ctx.raw2.concepts_schedule), enabled: window.__tf.ctx.explain.enabled(), off: window.__tf.fx26.offer([{ t: 'jackpot' }]), seen: JSON.stringify(window.__tf.state.settings.tutorialSeen), st: window.__tf.fx26.state() })"
with sync_playwright() as p:
    br = p.chromium.launch()
    page = br.new_context(viewport={'width': 1280, 'height': 720}, bypass_csp=True).new_page()
    c = C1(page)
    c.boot(tutorial=True)
    page.evaluate("() => window.__tf.state.patchSettings({ tutorialV2Seen: true })")
    c.start_battle()
    time.sleep(1)
    print(page.evaluate(JS))
    br.close()
