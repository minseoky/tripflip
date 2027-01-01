"""FX82 캡처: 열기 표기 🔥n 통일 — 과복용·버섯 방울·껍질 방패(강화)·항온기·성냥갑이 전투 1탭/2탭·보상·주머니·도감에서 어떻게 보이는가.
usage: docker run --rm --network host -v /home/agent/work/tripflip:/w -w /w lunch-pw:1 python3 tools/fx82_shots.py [BASE]
결과: out/fx82/<pc1280|touch>_<battle|reward|shop|pouch|codex>*.png"""
import sys
import time
sys.path.insert(0, '/w/tools')
from playwright.sync_api import sync_playwright
from fx41_lib import S

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://localhost:8391')
OUT = '/w/out/fx82'
POUCH = ['RAR_overdose', 'MOG_puffball', 'MOG_cap_shield', 'UNC_thermostat', 'COM_match_box', 'UNC_kiln', 'MOG_slow_burn', 'BAS_shell', 'BAS_jab', 'BAS_penny']
IDS = ['RAR_overdose', 'MOG_puffball', 'MOG_cap_shield', 'UNC_thermostat', 'COM_match_box']

with sync_playwright() as pw:
    br = pw.chromium.launch()
    for mode, w, h, touch in [('pc1280', 1280, 720, False), ('touch', 844, 390, True)]:
        ctx = br.new_context(viewport={'width': w, 'height': h}, has_touch=touch, is_mobile=touch, bypass_csp=True)
        page = ctx.new_page()
        s = S(page, touch, BASE, OUT, 'x')
        s.boot()
        s.js("const m = await import('/src/client/explain/schedule.js'); const tf = __ua.tf();"
             " for (const id of ['firstBattle', 'secondBattle']) { tf.ctx.state.patchSettings(m.hintSeenPatch(tf.ctx.state.settings, id)); }")
        s.js(f"await __ua.newRun({{pouch: {POUCH!r}}}); const run = __ua.tf().ctx.state.run;"
             " run.pouch.cards[2].up = {H: 1, T: 1}; run.pouch.cards[0].up = {H: 1, T: 1}; __ua.tf().ctx.state.commitRun(run);"
             " await __ua.node('combat', {keep: true}); await __ua.sleep(2500);")
        for _ in range(20):
            if page.evaluate("() => window.__tf.c1 ? window.__tf.c1.rects().hand.length : 0"):
                break
            time.sleep(0.5)
        page.evaluate("() => window.__tf.c1.skip()")
        time.sleep(0.8)
        hand = page.evaluate("() => window.__tf.c1.rects().hand")
        for i in range(min(5, len(hand))):
            s.move(hand[i]['cx'], hand[i]['cy'], 0.7) if not touch else s.tap(hand[i]['cx'], hand[i]['cy'], 0.2)
            s.shot(f'{mode}_battle{i}')
        if touch and hand:
            s.tap(hand[0]['cx'], hand[0]['cy'], 0.2)
            s.shot(f'{mode}_battle0_tap2')
        s.js("__ua.tf().autoWin(); await __ua.sleep(900);"
             f"__ua.tf().ctx.state.run.reward.coins = {IDS[:3]!r}; __ua.tf().scenes.go('reward'); await __ua.sleep(900);")
        s.shot(f'{mode}_reward')
        s.js(f"__ua.tf().ctx.state.run.reward.coins = {IDS[3:]!r}; __ua.tf().scenes.go('reward'); await __ua.sleep(900);")
        s.shot(f'{mode}_reward2')
        s.js("await __ua.node('shop', {gold: 400}); await __ua.sleep(900);")
        s.shot(f'{mode}_shop')
        s.js("await __ua.node('rest', {}); __ua.tf().scenes.push('pouchView', {}); await __ua.sleep(600);")
        s.shot(f'{mode}_pouch')
        s.js("const tf = __ua.tf(); const t = window.__tf; t.ctx.state.codex({ coins: (t.ctx.viewContent || t.ctx.content).listCoins().map(c => c.id) }); tf.scenes.go('codex'); await __ua.sleep(800);")
        s.shot(f'{mode}_codex')
        print(mode, 'errors', s.errs[:3])
        ctx.close()
    br.close()
