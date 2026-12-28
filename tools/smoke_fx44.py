"""FX44 스모크: 도감 코인 상세 카드(운세 팽이·혜성·모서리 코인)의 잭팟 줄 캡처 — PC 1280·터치 844.
usage: bash tools/fx44_srv.sh start; docker run --rm --network host -v /home/agent/work/tripflip:/w -w /w lunch-pw:1 python3 tools/smoke_fx44.py [BASE] [--prefix=a]
결과: out/fx44/<prefix>_<태그>_<코인>.png"""
import sys
import time
sys.path.insert(0, '/w/tools')
from playwright.sync_api import sync_playwright
from fx41_lib import S

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://localhost:8321')
PREFIX = next((a.split('=', 1)[1] for a in sys.argv if a.startswith('--prefix=')), 'a')
OUT = '/w/out/fx44'
SIZES = [('pc1280', 1280, 720, False), ('touch844', 844, 390, True)]
COINS = ['운세 팽이', '혜성', '모서리 코인', '집게']

with sync_playwright() as pw:
    for tag, w, h, touch in SIZES:
        br = pw.chromium.launch()
        ctx = br.new_context(viewport={'width': w, 'height': h}, has_touch=touch, is_mobile=touch, bypass_csp=True)
        page = ctx.new_page()
        s = S(page, touch, BASE, OUT, tag)
        s.boot()
        q = {'q': ''}
        page.on('dialog', lambda d: d.accept(q['q']))
        page.evaluate("""() => { const t = window.__tf; const ids = (t.ctx.viewContent || t.ctx.content).listCoins().map(c => c.id); t.ctx.state.codex({ coins: ids }); }""")
        page.evaluate("() => window.__tf.scenes.go('codex')")
        time.sleep(0.8)
        for n in COINS:
            q['q'] = n
            s.click(441, 49, 0.3)
            time.sleep(0.2)
            s.shot(f'{PREFIX}_{tag}_{n}')
        print(tag, 'errors', s.errs[:3])
        br.close()
