"""FX82 캡처(3): 불씨 상태 툴팁의 "턴 시작 🔥n" 이 배지로 그려지는가. usage: docker run ... lunch-pw:1 python3 tools/fx82_ember.py [BASE]"""
import sys
import time
sys.path.insert(0, '/w/tools')
from playwright.sync_api import sync_playwright
from fx41_lib import S

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://localhost:8391')
OUT = '/w/out/fx82'

with sync_playwright() as pw:
    br = pw.chromium.launch()
    ctx = br.new_context(viewport={'width': 1280, 'height': 720}, bypass_csp=True)
    page = ctx.new_page()
    s = S(page, False, BASE, OUT, 'x')
    s.boot()
    s.js("const m = await import('/src/client/explain/schedule.js'); const tf = __ua.tf();"
         " for (const id of ['firstBattle', 'secondBattle']) { tf.ctx.state.patchSettings(m.hintSeenPatch(tf.ctx.state.settings, id)); }")
    s.js("await __ua.newRun({}); await __ua.node('combat', {keep: true}); await __ua.sleep(2500);")
    for _ in range(20):
        if page.evaluate("() => window.__tf.c1 ? window.__tf.c1.rects().hand.length : 0"):
            break
        time.sleep(0.5)
    page.evaluate("() => window.__tf.c1.skip()")
    time.sleep(0.8)
    print(page.evaluate("() => Object.keys(window.__tf.c1 || {})"))
    s.js("const run = __ua.tf().ctx.state.run; run.battle.player.statuses.ember = 2; const S = window.__tf.c1.S; S.disp.player.statuses = { ...(S.disp.player.statuses || {}), ember: 2 }; S.refreshInfo && S.refreshInfo(); await __ua.sleep(300);")
    time.sleep(1.0)
    s.shot('pc1280_ember_status')
    s.move(62, 262, 0.9)
    s.shot('pc1280_ember_tip')
    print('errors', s.errs[:3])
    br.close()
