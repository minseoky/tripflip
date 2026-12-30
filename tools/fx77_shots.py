"""FX77 캡처: 주머니 보기 하단 카드(앞·뒤·잭팟 확률 + ★ 잭팟 줄) — 코인 3종 × 3 뷰포트(+ 눌 코인).
usage: docker run --rm --network host -v /home/agent/work/tripflip:/w -w /w lunch-pw:1 python3 tools/fx77_shots.py [BASE] --prefix=before|after
결과: out/fx77/<prefix>_<뷰포트>_<코인>.png (하단 카드 클립 + 전체 화면 1장)"""
import sys
import time
sys.path.insert(0, '/w/tools')
from playwright.sync_api import sync_playwright
from fx41_lib import S

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://localhost:8382')
PREFIX = next((a.split('=', 1)[1] for a in sys.argv if a.startswith('--prefix=')), 'after')
POUCH = ['NUL_black_cat', 'UNC_two_faced', 'ZIZ_rhythm', 'NUL_moth', 'BAS_jab', 'BAS_shell', 'BAS_shell', 'BAS_shell']
SET = """async (ids) => {
  const tf = window.__tf; const run = tf.ctx.state.run;
  run.pouch = { ...run.pouch, cards: ids.map((id, i) => ({ inst: 'k' + (i + 1), id, up: { H: 0, T: 0 }, merged: false })), nextInst: ids.length + 1 };
  tf.scenes.go('pouchView'); await window.__ua.sleep(900);
}"""

with sync_playwright() as pw:
    br = pw.chromium.launch()
    for mode, w, h, touch in [('pc1280', 1280, 720, False), ('pc1366', 1366, 768, False), ('touch', 844, 390, True)]:
        ctx = br.new_context(viewport={'width': w, 'height': h}, has_touch=touch, is_mobile=touch, bypass_csp=True)
        s = S(ctx.new_page(), touch, BASE, '/w/out/fx77', 'x')
        s.boot()
        s.js("await __ua.newRun({act: 1}); await __ua.sleep(800);")
        s.page.evaluate(SET, POUCH)
        time.sleep(0.5)
        coins = [{'x': 30 + col * 56, 'y': 94, 'w': 56, 'h': 60, 'l': ''} for col in range(len(POUCH))]  # 격자 칸(pouchview.js GRID/CELL)
        for i, name in [(0, 'nul_black_cat'), (1, 'two_faced'), (2, 'no_jackpot'), (3, 'nul_moth')]:
            if i >= len(coins):
                continue
            c = coins[i]
            cx, cy = c['x'] + c['w'] / 2, c['y'] + c['h'] / 2
            if touch:
                s.click(cx, cy, 0.6)  # 탭으로 고른 코인은 하단 카드에 고정된다
            else:
                s.move(cx, cy, 0.8)  # PC 는 호버(클릭하면 코인 상세로 넘어간다)
            r = s.page.evaluate("() => window.__ua.canvasRect()")
            kx = r['w'] / 640
            clip = {'x': r['x'] + 14 * kx, 'y': r['y'] + 292 * kx, 'width': 460 * kx, 'height': 64 * kx}
            s.page.screenshot(path=f'/w/out/fx77/{PREFIX}_{mode}_{name}.png', clip=clip)
            if name == 'nul_black_cat':
                s.page.screenshot(path=f'/w/out/fx77/{PREFIX}_{mode}_full.png')
        print(mode, 'errors', s.errs[:3])
    br.close()
