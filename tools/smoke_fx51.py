"""FX51 스모크: 방어 코인 정산 — 열기 배수가 방어에도 곱해진 값(코인 아래 숫자·합계·툴팁 산식).
사용: bash tools/fx51_srv.sh start (8328)  →  docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/smoke_fx51.py [BASE] [pc|touch]
캡처: out/fx51/*.png"""
import os
import sys
import time
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8328'
MODE = sys.argv[2] if len(sys.argv) > 2 else 'pc'
os.environ['BASE'] = BASE
sys.path.insert(0, '/w/tools') if os.path.isdir('/w') else sys.path.insert(0, 'tools')
import c1_lib as L  # noqa: E402

OUT = '/w/out/fx51' if os.path.isdir('/w') else os.path.abspath('out/fx51')
os.makedirs(OUT, exist_ok=True)
L.OUT = OUT
VP = {'width': 1280, 'height': 720} if MODE == 'pc' else {'width': 844, 'height': 390}
checks = []


def check(name, ok, extra=''):
    checks.append(bool(ok))
    print(('PASS ' if ok else 'FAIL ') + name + (f'  {extra}' if extra else ''), flush=True)


with sync_playwright() as pw:
    b = pw.chromium.launch()
    kw = {'viewport': VP, 'bypass_csp': True}
    if MODE == 'touch':
        kw.update({'has_touch': True, 'is_mobile': True, 'device_scale_factor': 2})
    page = b.new_context(**kw).new_page()
    c = L.C1(page)
    c.boot()
    js = page.evaluate
    for heat in (3, 7):
        c.start_battle(seed=7, pouch=['BAS_shell', 'BAS_jab', 'BAS_shell', 'BAS_penny', 'BAS_jab'])
        time.sleep(0.8)
        for cid, face in [('BAS_shell', 'H'), ('BAS_jab', 'H')]:
            hand = c.rects()['hand']
            h = next(x for x in hand if x['id'] == cid)
            js("(o) => window.__tf.c1.force(o)", {'face': face, 'bust': False, 'inst': h['inst']})
            c.drag_up(h['cx'], h['cy'])
            c.wait_idle()
            time.sleep(0.3)
        js("(n) => window.__tf.c1.setHeat(n)", heat)
        js("() => window.__tf.c1.S.refreshPreview()")
        time.sleep(0.5)
        lines = js("""async () => { const m = await import('/src/client/battle/v2/model.js'); const S = window.__tf.c1.S;
          return [...S.previewMap.values()].map((p) => m.coinFormulaLines(p, { name: 'x', face: 'H' }).join('|')); }""")
        print(heat, lines)
        check(f'열기 {heat}: 방어 산식 줄', any('면 방어 6 × 배수' in l for l in lines), str(lines)[:160])
        c.move(5, 5)
        time.sleep(0.4)
        c.shot(f'{MODE}_heat{heat}_table')
        tb = c.rects()['table']
        if MODE == 'touch':
            px, py = c.pt(tb[0]['x'] + 16, tb[0]['y'] + 16)
            page.mouse.move(px, py)
            page.mouse.down()
            time.sleep(0.2)
        else:
            c.move(tb[0]['x'] + 16, tb[0]['y'] + 16)
        time.sleep(0.6)
        c.shot(f'{MODE}_heat{heat}_tip')
        if MODE == 'touch':
            page.mouse.up()
        c.move(300, 240)
        time.sleep(0.8)
        c.shot(f'{MODE}_heat{heat}_settle')
        c.move(5, 5)
    print('PASS' if all(checks) else 'checks', len(checks), 'errors', c.errors[:3])
    b.close()
