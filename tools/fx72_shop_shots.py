"""FX72 캡처: 상점 코인 칸 최악 이름 5종(칸 폭 기준) — before 는 HEAD shop.js 를 라우팅.
usage: docker run --rm --network host -v /home/agent/work/tripflip:/w -w /w lunch-pw:1 python3 tools/fx72_shop_shots.py [BASE] --prefix=before|after
결과: out/fx72/<prefix>_shop_<모드>_worst<k>.png"""
import json
import sys
import time
sys.path.insert(0, '/w/tools')
from playwright.sync_api import sync_playwright
from fx41_lib import S

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://localhost:8368')
PREFIX = next((a.split('=', 1)[1] for a in sys.argv if a.startswith('--prefix=')), 'after')
WORST = json.load(open('/w/out/fx72/names.json'))[:5]
IDS = """async (names) => {
  const d = await (await fetch('/data/v2/coins.json')).json();
  return names.map((n) => d.coins.find((c) => c.name === n).id);
}"""
SET = """async ([ids, sold]) => {
  const tf = window.__tf; const run = tf.ctx.state.run;
  ids.forEach((id, i) => { if (run.shop.coins[i]) { run.shop.coins[i].id = id; run.shop.coins[i].sold = i === sold; run.shop.coins[i].price = [12, 45, 130, 8, 77][i]; } });
  run.gold = 60;
  tf.scenes.go('shop'); await window.__ua.sleep(900);
}"""

with sync_playwright() as pw:
    br = pw.chromium.launch()
    for mode, w, h, touch in [('pc1280', 1280, 720, False), ('touch', 844, 390, True)]:
        ctx = br.new_context(viewport={'width': w, 'height': h}, has_touch=touch, is_mobile=touch, bypass_csp=True)
        if PREFIX == 'before':
            ctx.route('**/src/client/scenes/shop.js*', lambda route, request=None: route.fulfill(path='/w/out/fx72/head/shop.js', content_type='text/javascript'))
        s = S(ctx.new_page(), touch, BASE, '/w/out/fx72', 'x')
        s.boot()
        s.js("await __ua.newRun({act: 1}); await __ua.node('shop', {keep: true}); await __ua.sleep(800);")
        ids = s.page.evaluate(IDS, [r['name'] for r in WORST])
        print(mode, ids)
        for k, sold in enumerate([-1, 3]):
            s.page.evaluate(SET, [ids, sold])
            time.sleep(0.8)
            r = s.page.evaluate("() => window.__ua.canvasRect()")
            kx = r['w'] / 640
            clip = {'x': r['x'] + 160 * kx, 'y': r['y'] + 40 * kx, 'width': 480 * kx, 'height': 150 * kx}
            s.page.screenshot(path=f'/w/out/fx72/{PREFIX}_shop_{mode}_worst{k}.png', clip=clip)
        print(mode, 'errors', s.errs[:3])
    br.close()
