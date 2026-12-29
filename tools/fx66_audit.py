"""FX66: 도감 코인 상세 패널 — 전 코인 × PC 1280·1366·터치 844 에서 코인 그림·설명 상자 사각형이 모두 같은지 + 스크롤 동작 + 캡처.
usage: docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/fx66_audit.py [BASE] [--shots]
디버그 훅 __tf.codexDetail 을 읽는다. 위반이 있으면 exit 1."""
import json
import sys
import time
sys.path.insert(0, '/w/tools')
from playwright.sync_api import sync_playwright
from fx41_lib import S

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://localhost:8361')
SHOTS = '--shots' in sys.argv
OUT = '/w/out/fx66'
SIZES = [('pc1280', 1280, 720, False), ('pc1366', 1366, 768, False), ('touch844', 844, 390, True)]
SEED_JS = "() => { const t = window.__tf; const ids = (t.ctx.viewContent || t.ctx.content).listCoins().map(c => c.id); t.ctx.state.codex({ coins: ids.slice(0, ids.length - 3) }); }"  # 마지막 3종은 미발견(???)


def run(p, tag, w, h, touch, rows):
    br = p.chromium.launch()
    ctx = br.new_context(viewport={'width': w, 'height': h}, has_touch=touch, is_mobile=touch, bypass_csp=True)
    page = ctx.new_page()
    s = S(page, touch, BASE, OUT, tag)
    s.boot()
    q = {'q': ''}
    page.on('dialog', lambda d: d.accept(q['q']))
    page.evaluate(SEED_JS)
    page.evaluate("() => window.__tf.scenes.go('codex')")
    time.sleep(0.8)
    names = page.evaluate("() => (window.__tf.ctx.viewContent || window.__tf.ctx.content).listCoins().map(c => c.name)")
    for n in names:
        q['q'] = n
        s.click(441, 49, 0.2)
        time.sleep(0.1)
        d = page.evaluate("() => window.__tf.codexDetail")
        rows.append({'tag': tag, 'name': n, **(d or {})})
    # 미발견(???) 칸: 격자 앞쪽 칸을 눌러 본다(발견 칸이 섞여도 같은 훅을 읽는다)
    q['q'] = ''
    s.click(441, 49, 0.2)
    for r_ in range(3):
        for c_ in range(9):
            s.click(12 + c_ * 42 + 20, 132 + r_ * 42, 0.12)
            d = page.evaluate("() => window.__tf.codexDetail")
            rows.append({'tag': tag, 'name': f'grid{r_}{c_}', **(d or {})})
    # 스크롤 동작: 긴 설명 코인에서 휠(PC)·드래그(터치)
    q['q'] = '집게'
    s.click(441, 49, 0.3)
    time.sleep(0.2)
    d0 = page.evaluate("() => window.__tf.codexDetail")
    bx = d0['box']
    cx, cy = bx['x'] + bx['w'] / 2, bx['y'] + bx['h'] / 2
    px, py = s.pt(cx, cy)
    page.mouse.move(px, py)
    if SHOTS:
        s.shot(f'after_{tag}_top')
    if not touch:
        page.mouse.wheel(0, 120)
    else:
        a, b = s.pt(cx, cy + 60), s.pt(cx, cy - 60)
        page.mouse.move(*a)
        page.mouse.down()
        page.mouse.move(*b, steps=6)
        page.mouse.up()
    time.sleep(0.3)
    d1 = page.evaluate("() => window.__tf.codexDetail")
    if SHOTS:
        s.shot(f'after_{tag}_scrolled')
    page.keyboard.press('End')
    time.sleep(0.2)
    d2 = page.evaluate("() => window.__tf.codexDetail")
    if SHOTS:
        s.shot(f'after_{tag}_end')
    print('SCROLL', json.dumps({'tag': tag, 'top': d0['pos'], 'max': d0['max'], 'after_move': d1['pos'], 'after_End': d2['pos']}))
    print('errors', s.errs[:3])
    br.close()


rows = []
with sync_playwright() as pw:
    for tag, w, h, touch in SIZES:
        run(pw, tag, w, h, touch, rows)
json.dump(rows, open(f'{OUT}/after_browser_rects.json', 'w'), ensure_ascii=False)
bad = [r for r in rows if not r.get('coin') or r['coin'] != rows[0]['coin'] or r['box'] != rows[0]['box']]
print('rows', len(rows), 'undiscovered', sum(1 for r in rows if not r.get('discovered')), 'VIOLATIONS', len(bad), [r['name'] for r in bad][:10])
sys.exit(1 if bad else 0)
