"""FX78 캡처: 열기 표기 정합 — 껍질 방패·네온 잽·글림 운세 다트의 면 문구(🔥N 접두)가 전투 툴팁·보상 카드·주머니 보기·도감에 맞게 보이는가.
usage: docker run --rm --network host -v /home/agent/work/tripflip:/w -w /w lunch-pw:1 python3 tools/fx78_shots.py [BASE]
결과: out/fx78/<pc1280|pc1366|touch>_<battle|reward|pouch|codex>.png"""
import sys
import time
sys.path.insert(0, '/w/tools')
from playwright.sync_api import sync_playwright
from fx41_lib import S

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://localhost:8383')
OUT = '/w/out/fx78'
POUCH = ['BAS_shell', 'BAS_jab', 'GLM_fortune_dart', 'GLM_wish_bell', 'BAS_penny', 'GLM_halo', 'BAS_shell', 'BAS_jab', 'GLM_fortune_dart', 'GLM_sunspot']

with sync_playwright() as pw:
    br = pw.chromium.launch()
    for mode, w, h, touch in [('pc1280', 1280, 720, False), ('pc1366', 1366, 768, False), ('touch', 844, 390, True)]:
        ctx = br.new_context(viewport={'width': w, 'height': h}, has_touch=touch, is_mobile=touch, bypass_csp=True)
        page = ctx.new_page()
        s = S(page, touch, BASE, OUT, 'x')
        s.boot()
        s.js("const m = await import('/src/client/explain/schedule.js'); const tf = __ua.tf();"
             " for (const id of ['firstBattle', 'secondBattle']) { tf.ctx.state.patchSettings(m.hintSeenPatch(tf.ctx.state.settings, id)); }")
        s.js(f"await __ua.newRun({{pouch: {POUCH!r}}}); const run = __ua.tf().ctx.state.run;"
             " run.pouch.cards[1].up = {H: 1, T: 1}; run.pouch.cards[2].up = {H: 1, T: 1}; __ua.tf().ctx.state.commitRun(run);"
             " await __ua.node('combat', {keep: true}); await __ua.sleep(2500);")
        for _ in range(20):
            if page.evaluate("() => window.__tf.c1 ? window.__tf.c1.rects().hand.length : 0"):
                break
            time.sleep(0.5)
        page.evaluate("() => window.__tf.c1.skip()")
        time.sleep(0.8)
        hand = page.evaluate("() => window.__tf.c1.rects().hand")
        names = page.evaluate("() => window.__tf.c1.rects().hand.map(h => h.inst)")
        # 손패 코인에 차례로 호버 — 어떤 코인이 잡히든 툴팁 문구와 하단 열기 막대를 본다
        for i in (0, 1, 2):
            if i < len(hand):
                s.move(hand[i]['cx'], hand[i]['cy'], 0.7)
                s.shot(f'{mode}_battle{i}')
        s.js("__ua.tf().autoWin(); await __ua.sleep(900);"
             "__ua.tf().ctx.state.run.reward.coins = ['BAS_shell', 'BAS_jab', 'GLM_fortune_dart']; __ua.tf().scenes.go('reward'); await __ua.sleep(900);")
        s.shot(f'{mode}_reward')
        s.js("await __ua.node('rest', {}); __ua.tf().scenes.push('pouchView', {}); await __ua.sleep(600);")
        s.shot(f'{mode}_pouch')
        s.js("const tf = __ua.tf(); const t = window.__tf; t.ctx.state.codex({ coins: (t.ctx.viewContent || t.ctx.content).listCoins().map(c => c.id) }); tf.scenes.go('codex'); await __ua.sleep(800);")
        s.shot(f'{mode}_codex')
        print(mode, 'errors', s.errs[:3])
        ctx.close()
    br.close()
