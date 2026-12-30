"""FX75 캡처: 상점 하단 패널의 코인 확률(앞·뒤·잭팟) — 3 뷰포트 × (잭팟 있음/없음/E면 있는 코인) + Shift 상세.
usage: docker run --rm --network host -v /home/agent/work/tripflip:/w -w /w lunch-pw:1 python3 tools/fx75_shots.py [BASE] --prefix=before|after
결과: out/fx75/<prefix>_<뷰포트>_<종류>[_shift].png (하단 패널 클립)"""
import sys
import time
sys.path.insert(0, '/w/tools')
from playwright.sync_api import sync_playwright
from fx41_lib import S

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://localhost:8380')
PREFIX = next((a.split('=', 1)[1] for a in sys.argv if a.startswith('--prefix=')), 'after')
KINDS = {'jackpot': 'BAS_jab', 'none': 'ZIZ_rhythm', 'curse': 'CUR_mimic_mold'}
SET = """async (id) => {
  const tf = window.__tf; const run = tf.ctx.state.run;
  run.shop.coins[0].id = id; run.shop.coins[0].sold = false; run.shop.coins[0].price = 20; run.gold = 90;
  tf.scenes.go('shop'); await window.__ua.sleep(900);
}"""
EBRANCH = """async () => {
  const d = await (await fetch('/data/v2/coins.json')).json(); const c = window.__tf.ctx.content;
  const hit = d.coins.filter((x) => { try { return c.coinView({ id: x.id, up: { H: 0, T: 0 }, merged: false }).jackpotText; } catch (e) { return false; } });
  return hit.map((x) => x.id);
}"""

with sync_playwright() as pw:
    br = pw.chromium.launch()
    for mode, w, h, touch in [('pc1280', 1280, 720, False), ('pc1366', 1366, 768, False), ('touch', 844, 390, True)]:
        ctx = br.new_context(viewport={'width': w, 'height': h}, has_touch=touch, is_mobile=touch, bypass_csp=True)
        s = S(ctx.new_page(), touch, BASE, '/w/out/fx75', 'x')
        s.boot()
        s.js("await __ua.newRun({act: 1}); await __ua.node('shop', {keep: true}); await __ua.sleep(800);")
        eb = s.page.evaluate(EBRANCH)
        kinds = dict(KINDS)
        kinds['ebranch'] = eb[0] if eb else 'BAS_jab'
        print(mode, kinds)
        for k, cid in kinds.items():
            s.page.evaluate(SET, cid)
            time.sleep(0.6)
            if touch:
                s.tap(207, 94, wait=0.6)
            else:
                s.move(207, 94, wait=0.7)
            r = s.page.evaluate("() => window.__ua.canvasRect()")
            kx = r['w'] / 640
            clip = {'x': r['x'] + 160 * kx, 'y': r['y'] + 255 * kx, 'width': 375 * kx, 'height': 100 * kx}
            s.page.screenshot(path=f'/w/out/fx75/{PREFIX}_{mode}_{k}.png', clip=clip)
            if not touch:
                s.page.keyboard.down('Shift')
                time.sleep(0.5)
                s.page.screenshot(path=f'/w/out/fx75/{PREFIX}_{mode}_{k}_shift.png', clip=clip)
                s.page.keyboard.up('Shift')
        print(mode, 'errors', s.errs[:3])
    br.close()
