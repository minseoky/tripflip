"""VER2: 도감 코인 상세(전부 발견 상태) — 짧은 설명·긴 설명(스크롤 맨 위/중간/끝)·미발견. usage: python3 tools/ver2_codex.py BASE WxH
결과 out/ver2/codex_<WxH>_*.png"""
import sys
import time
sys.path.insert(0, '/w/tools')
from playwright.sync_api import sync_playwright
from fx41_lib import S

base, res = sys.argv[1:3]
W, H = (int(v) for v in res.split('x'))
touch = W < 900
with sync_playwright() as pw:
    br = pw.chromium.launch()
    ctx = br.new_context(viewport={'width': W, 'height': H}, has_touch=touch, is_mobile=touch, bypass_csp=True)
    page = ctx.new_page()
    s = S(page, touch, base, '/w/out/ver2', f'codex_{res}')
    s.boot()
    q = {'q': ''}
    page.on('dialog', lambda d: d.accept(q['q']))
    page.evaluate("""() => { const t = window.__tf; const ids = (t.ctx.viewContent || t.ctx.content).listCoins().map(c => c.id); t.ctx.state.codex({ coins: ids.slice(0, 60) }); }""")
    page.evaluate("() => window.__tf.scenes.go('codex')")
    time.sleep(0.8)
    for n, tag in (('네온 잽', 'short'), ('집게', 'long')):
        q['q'] = n
        s.click(441, 49, 0.3)
        time.sleep(0.4)
        d = page.evaluate("() => window.__tf.codexDetail")
        print(n, d and (d['coin'], d['discovered']))
        s.shot(f'codex_{res}_{tag}_top')
        if tag == 'long':
            px, py = s.pt(517, 250)
            page.mouse.move(px, py)
            for k in range(2):
                page.mouse.wheel(0, 120)
                time.sleep(0.3)
            s.shot(f'codex_{res}_{tag}_mid')
            for k in range(6):
                page.mouse.wheel(0, 200)
                time.sleep(0.2)
            time.sleep(0.5)
            s.shot(f'codex_{res}_{tag}_end')
    print('errors', s.errs[:3])
    br.close()
