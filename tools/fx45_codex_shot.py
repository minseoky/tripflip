"""FX45: 도감 코인 상세 캡처. usage: python3 tools/fx45_codex_shot.py BASE WxH tag 코인이름..."""
import sys
import time
sys.path.insert(0, '/w/tools')
from playwright.sync_api import sync_playwright
from fx41_lib import S

base, res, tag = sys.argv[1:4]
names = sys.argv[4:]
W, H = (int(v) for v in res.split('x'))
touch = W < 900
with sync_playwright() as pw:
    br = pw.chromium.launch()
    ctx = br.new_context(viewport={'width': W, 'height': H}, has_touch=touch, is_mobile=touch, bypass_csp=True)
    page = ctx.new_page()
    s = S(page, touch, base, '/w/out/fx45', tag)
    s.boot()
    q = {'q': ''}
    page.on('dialog', lambda d: d.accept(q['q']))
    page.evaluate("""() => { const t = window.__tf; const ids = (t.ctx.viewContent || t.ctx.content).listCoins().map(c => c.id); t.ctx.state.codex({ coins: ids }); }""")
    page.evaluate("() => window.__tf.scenes.go('codex')")
    time.sleep(0.8)
    for n in names:
        q['q'] = n
        s.click(441, 49, 0.25)
        time.sleep(0.4)
        s.shot(f'{tag}_{res}_{n}')
    print('errors', s.errs[:3])
    br.close()
