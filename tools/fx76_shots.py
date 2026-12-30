"""FX76 캡처: ★ 잭팟 줄 — 상점 하단 패널·보상 카드·도감 상세 × 코인 3종(+ 줄 없는 대조 코인) × PC·터치.
usage: docker run --rm --network host -v /home/agent/work/tripflip:/w -w /w lunch-pw:1 python3 tools/fx76_shots.py [BASE]
결과: out/fx76/<pc|touch>_<shop|shopdetail|reward|codex>_<코인>.png"""
import sys
import time
sys.path.insert(0, '/w/tools')
from playwright.sync_api import sync_playwright
from fx41_lib import S

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://localhost:8381')
COINS = ['UNC_two_faced', 'RAR_supernova', 'NUL_black_cat', 'BAS_jab']
NAMES = {'UNC_two_faced': '두 얼굴 동전', 'RAR_supernova': '초신성', 'NUL_black_cat': '검은 고양이', 'BAS_jab': '네온 잽'}
SET_SHOP = """async (id) => {
  const tf = window.__tf; const run = tf.ctx.state.run;
  run.shop.coins[0].id = id; run.shop.coins[0].sold = false; run.shop.coins[0].price = 20; run.gold = 90;
  tf.scenes.go('shop'); await window.__ua.sleep(900);
}"""
LINE = """(id) => { const t = window.__tf; const v = (t.ctx.viewContent || t.ctx.content).coinView({ id, up: { H: 0, T: 0 } }); return v.jackpotText; }"""

with sync_playwright() as pw:
    br = pw.chromium.launch()
    for mode, w, h, touch in [('pc', 1280, 720, False), ('touch', 844, 390, True)]:
        ctx = br.new_context(viewport={'width': w, 'height': h}, has_touch=touch, is_mobile=touch, bypass_csp=True)
        page = ctx.new_page()
        s = S(page, touch, BASE, '/w/out/fx76', 'x')
        s.boot()
        # 상점 하단 패널(기본 → 상세)
        s.js("await __ua.newRun({act: 1}); await __ua.node('shop', {keep: true}); await __ua.sleep(800);")
        for cid in COINS:
            print(mode, cid, 'line:', page.evaluate(LINE, cid))
        for cid in COINS:
            page.evaluate(SET_SHOP, cid)
            time.sleep(0.5)
            if touch:
                s.tap(207, 94, wait=0.7)
            else:
                s.move(207, 94, wait=0.8)
            s.shot(f'{mode}_shop_{cid}')
            if touch:
                s.longpress(207, 94, 0.7, 0.6)
            else:
                s.shift_move(208, 94, 0.7)
            s.shot(f'{mode}_shopdetail_{cid}')
            if not touch:
                s.shift_up()
        # 보상 카드 3장(편집 코인 3종) — 가운데 카드 호버
        s.js("await __ua.node('combat', {}); __ua.tf().autoWin(); await __ua.sleep(900);"
             "__ua.tf().ctx.state.run.reward.coins = ['UNC_two_faced', 'RAR_supernova', 'NUL_black_cat']; __ua.tf().scenes.go('reward'); await __ua.sleep(900);")
        cells = page.evaluate("() => { const c = window.__tf.scenes.current(); return c && c.scene.debugCells ? c.scene.debugCells() : []; }")
        for i, cid in enumerate(['UNC_two_faced', 'RAR_supernova', 'NUL_black_cat']):
            if i >= len(cells):
                break
            c = cells[i]
            if touch:
                s.longpress(c['x'], c['y'], 0.7, 0.6)
            else:
                s.shift_move(c['x'] + 1, c['y'], 0.7)
            s.shot(f'{mode}_reward_{cid}')
            if not touch:
                s.shift_up()
            s.move(5, 355, 0.2) if not touch else None
        # 도감: 이름 검색 → 상세
        q = {'q': ''}
        page.on('dialog', lambda d: d.accept(q['q']))
        page.evaluate("""() => { const t = window.__tf; const ids = (t.ctx.viewContent || t.ctx.content).listCoins().map(c => c.id); t.ctx.state.codex({ coins: ids }); }""")
        page.evaluate("() => window.__tf.scenes.go('codex')")
        time.sleep(0.8)
        for cid in COINS[:3]:
            q['q'] = NAMES[cid]
            s.click(441, 49, 0.25)
            time.sleep(0.5)
            s.shot(f'{mode}_codexlist_{cid}')
            cl = page.evaluate("() => { const c = window.__tf.scenes.current(); return c && c.scene.debugCells ? c.scene.debugCells() : []; }")
            if cl:
                s.click(cl[0]['x'], cl[0]['y'], 0.6)
                s.shot(f'{mode}_codex_{cid}')
                page.keyboard.press('Escape')
                time.sleep(0.4)
        print(mode, 'errors', s.errs[:3])
    br.close()
