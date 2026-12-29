"""FX66: 도감 코인 상세 캡처 — 짧은 설명·긴 설명·미발견(???) 을 같은 해상도에서 나란히 본다.
usage: docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/fx66_shots.py BASE WxH tag [코인이름 ...]   (이름 대신 ??? 를 주면 미발견 첫 코인)"""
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
    s = S(page, touch, base, '/w/out/fx66', tag)
    s.boot()
    q = {'q': ''}
    page.on('dialog', lambda d: d.accept(q['q']))
    page.evaluate("""() => { const t = window.__tf; const ids = (t.ctx.viewContent || t.ctx.content).listCoins().map(c => c.id); t.ctx.state.codex({ coins: ids.slice(0, 1) }); }""")
    page.evaluate("() => window.__tf.scenes.go('codex')")
    time.sleep(0.8)
    for n in names:
        if n == '???':
            q['q'] = ''
            s.click(441, 49, 0.25)
            s.click(116, 132, 0.4)  # 격자 셋째 칸 = 미발견(게스트 세이브가 서버에 남아 있어 앞 칸 일부는 발견 상태)
        else:
            q['q'] = n
            s.click(441, 49, 0.25)
        time.sleep(0.4)
        d = page.evaluate("() => window.__tf.codexDetail")
        print(n, d and (d['coin'], d['discovered'], d['max']))
        s.shot(f'{tag}_{res}_{"locked" if n == "???" else n}')
    print('errors', s.errs[:3])
    br.close()
