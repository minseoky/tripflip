"""FX43 도감 코인 상세(툴팁 카드)·키워드 패널 위치 감사.
도감 코인 전부를 이름 검색으로 골라 카드(kind 'coin')·키워드 패널(kind 'kw') 사각형이 화면(640×360) 안에 있고
도감 상세 영역(DET 408,92,220×258)과 겹치는지(= 제자리) 를 잰다. PC 1280×720·1366×768·터치 844×390.
usage: docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/codex_tip_audit.py [BASE] [--shots]
위반 코인 목록을 표로 출력한다(0 이면 exit 0)."""
import sys
import time
sys.path.insert(0, '/w/tools')
from playwright.sync_api import sync_playwright
from fx41_lib import S

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://localhost:8320')
SHOTS = '--shots' in sys.argv
OUT = '/w/out/fx43'
DET = {'x': 408, 'y': 92, 'w': 220, 'h': 258}
SIZES = [('pc1280', 1280, 720, False), ('pc1366', 1366, 768, False), ('touch844', 844, 390, True)]
SPECIAL = ['집게', '따라쟁이 곰팡이']


def inside(t):
    return t['x'] >= 0 and t['y'] >= 0 and t['x'] + t['w'] <= 640 and t['y'] + t['h'] <= 360


def near_det(t):
    return t['x'] >= DET['x'] - 6 and t['x'] + t['w'] <= DET['x'] + DET['w'] + 6 and t['y'] >= DET['y'] - 6 and t['y'] + t['h'] <= DET['y'] + DET['h'] + 6


def run(p, tag, w, h, touch):
    br = p.chromium.launch()
    ctx = br.new_context(viewport={'width': w, 'height': h}, has_touch=touch, is_mobile=touch, bypass_csp=True)
    page = ctx.new_page()
    s = S(page, touch, BASE, OUT, tag)
    s.boot()
    names = {'q': ''}
    page.on('dialog', lambda d: d.accept(names['q']))
    page.evaluate("""() => { const t = window.__tf; const ids = (t.ctx.viewContent || t.ctx.content).listCoins().map(c => c.id); t.ctx.state.codex({ coins: ids }); }""")
    page.evaluate("() => window.__tf.scenes.go('codex')")
    time.sleep(0.8)
    coins = page.evaluate("() => (window.__tf.ctx.viewContent || window.__tf.ctx.content).listCoins().map(c => c.name)")
    order = SPECIAL + [n for n in coins if n not in SPECIAL]
    bad = []
    for n in order:
        names['q'] = n
        s.click(441, 49, 0.25)  # 검색 위젯(366,38,150,22)
        time.sleep(0.15)
        tips = [t for t in s.tips() if t['kind'] in ('coin', 'kw')]
        coin = [t for t in tips if t['kind'] == 'coin']
        why = []
        if len(coin) != 1:
            why.append(f'coin {len(coin)}개')
        for t in tips:
            if not inside(t):
                why.append(f"{t['kind']} 화면 밖 {t['x']},{t['y']},{t['w']}x{t['h']}")
            elif t['kind'] == 'coin' and not near_det(t):
                why.append(f"coin 상세 영역 밖 {t['x']},{t['y']},{t['w']}x{t['h']}")
        if why:
            bad.append((n, '; '.join(why)))
        if SHOTS and n in SPECIAL:
            s.shot(f'{SHOTS_PREFIX}_{tag}_{n}')
    print(f'[{tag}] 코인 {len(order)}개 점검, 위반 {len(bad)}')
    for n, why in bad:
        print(f'| {n} | {tag} | {why} |')
    print('errors', s.errs[:3])
    br.close()
    return bad


SHOTS_PREFIX = next((a.split('=', 1)[1] for a in sys.argv if a.startswith('--prefix=')), 'after')
with sync_playwright() as pw:
    total = []
    for tag, w, h, touch in SIZES:
        total += run(pw, tag, w, h, touch)
    print('VIOLATIONS', len(total), 'distinct coins', len({n for n, _ in total}))
    sys.exit(1 if total else 0)
