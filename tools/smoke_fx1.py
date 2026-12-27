"""FX1 스모크(터치·모바일·조작 UX): 상점 터치 구매(JA-01)·보상 확인 창 입력 차단(JA-03)·세로 회전 안내(JA-04)·전투 속도 버튼(HW-16)·손패 칸 고정(DY-10)·소모품 칸(HW-01).
사용: STORE_DIR=out/qa_store_fx1 PORT=8251 COOKIE_SECURE=false node src/server/server.js &
      docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/smoke_fx1.py [BASE_URL]
캡처: out/fx1/*.png"""
import os
import sys
import time
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8251'
ROOT = '/w' if os.path.isdir('/w') else os.path.abspath('.')
OUT = f'{ROOT}/out/fx1'
os.makedirs(OUT, exist_ok=True)
checks = []

GO = open(f'{ROOT}/tools/fx1_go.js').read()


def check(name, ok, extra=''):
    checks.append(bool(ok))
    print(('PASS ' if ok else 'FAIL ') + name + (f'  {extra}' if extra else ''), flush=True)


def new_page(p, w, h, touch):
    b = p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required'])
    kw = dict(viewport={'width': w, 'height': h}, bypass_csp=True, device_scale_factor=1)
    if touch:
        kw.update(has_touch=True, is_mobile=True)
    ctx = b.new_context(**kw)
    ctx.add_init_script('window.__tfTutorial = true;')
    page = ctx.new_page()
    errs = []
    page.on('pageerror', lambda e: errs.append(str(e)[:200]))
    page.goto(f'{BASE}/?debug=1&rules=1')
    page.wait_for_function('() => window.__tfReady === true', timeout=30000)
    time.sleep(0.8)
    return b, page, errs


def vp(page):
    return page.evaluate("() => { const r = document.getElementById('game').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height } }")


def tap(page, x, y, wait=0.35):
    v = vp(page)
    page.touchscreen.tap(v['x'] + (x + 0.5) * v['w'] / 640, v['y'] + (y + 0.5) * v['h'] / 360)
    time.sleep(wait)


def go(page, kind):
    page.evaluate(f"window.__fx1kind = '{kind}'")
    r = page.evaluate(GO)
    time.sleep(2.2)
    return r


def run(page):
    return page.evaluate("() => { const r = window.__tf.ctx.state.run; return r ? { gold: r.gold, pouch: r.pouch.cards.length, screen: r.screen } : null }")


def dismiss_cards(page):
    page.evaluate("() => window.__tf.ctx.state.patchSettings({ tutorialHints: false, tutorialDone: true })")


with sync_playwright() as p:
    # ── 1. 상점 터치 구매 ──
    b, page, errs = new_page(p, 844, 390, True)
    dismiss_cards(page)
    check('상점 진입', go(page, 'shop') == 'shop')
    g0 = run(page)['gold']
    tap(page, 207, 96)  # 첫 코인: 첫 탭 = 선택
    r1 = run(page)
    check('JA-01 첫 탭은 구매하지 않는다', r1['gold'] == g0 and r1['pouch'] == 10)
    tap(page, 207, 96)  # 두 번째 탭 = 구매
    r2 = run(page)
    check('JA-01 같은 코인 두 번째 탭에서 터치로 구매된다', r2['gold'] < g0 and r2['pouch'] == 11, f"gold {g0}→{r2['gold']} pouch {r2['pouch']}")
    page.screenshot(path=f'{OUT}/shop_touch.png')

    # ── 2. 보상 확인 창 입력 차단 ──
    go(page, 'combat')
    page.evaluate('() => window.__tf.autoWin()')
    time.sleep(2.5)
    pouch0 = run(page)['pouch']
    tap(page, 292, 100)  # 가운데 카드 첫 탭 = 선택
    tap(page, 500, 340)  # 계속(오른쪽 아래) → 확인 창
    modal = page.evaluate("() => window.__tf.widgets().map(w => w.label)")
    check('JA-03 계속 → 확인 창(돌아가기 버튼) 표시', '돌아가기' in modal, str(modal))
    # 창 뒤의 카드 위치를 눌러도 코인이 들어오지 않는다
    tap(page, 292, 100)
    tap(page, 292, 100)
    check('JA-03 확인 창이 떠 있는 동안 뒤 카드는 입력을 받지 않는다', run(page)['pouch'] == pouch0 and run(page)['screen'] == 'reward')
    w = [x for x in page.evaluate("() => window.__tf.widgets()") if x['label'] == '돌아가기'][0]
    tap(page, w['x'] + w['w'] // 2, w['y'] + w['h'] // 2)
    modal = page.evaluate("() => window.__tf.widgets().map(w => w.label)")
    check('JA-03 돌아가기가 눌려 창이 닫힌다', '돌아가기' not in modal, str(modal))
    page.screenshot(path=f'{OUT}/reward_modal.png')
    b.close()

    # ── 3. 전투: 소모품 칸·속도 버튼·손패 칸 고정 ──
    b, page, errs = new_page(p, 844, 390, True)
    dismiss_cards(page)
    go(page, 'combat')
    items = page.evaluate("() => window.__tf.k2 ? window.__tf.k2.rects().items.map(i => i.id) : null")
    check('HW-01 전투 첫 화면에 소모품 2개가 보인다', items is not None and [i for i in items if i] == ['ITM_trip_candy', 'ITM_luck_drop'], str(items))
    hand0 = page.evaluate("() => window.__tf.k2.rects().hand.map(c => c.cx)")
    tap(page, 620, 55)  # 속도 버튼
    sp = page.evaluate("() => window.__tf.ctx.state.settings.animSpeed + ':' + window.__tf.ctx.state.settings.fastAnim")
    check('HW-16 전투 HUD 속도 버튼으로 1.5× 로 바뀐다', sp == '1.5:true', sp)
    v = vp(page)
    ch = page.evaluate("() => window.__tf.k2.rects().hand")
    c1 = ch[1]
    sx, sy = v['x'] + (c1['cx'] + 0.5) * v['w'] / 640, v['y'] + (c1['cy'] + 0.5) * v['h'] / 360
    page.mouse.move(sx, sy)
    page.mouse.down()
    for i in range(1, 13):
        page.mouse.move(sx + 40 * i / 12, sy - 130 * i / 12)
        time.sleep(0.02)
    page.mouse.up()
    time.sleep(2.0)
    hand1 = page.evaluate("() => window.__tf.k2.rects().hand.map(c => c.cx)")
    check('DY-10 코인을 던져도 남은 손패는 제자리에 있다', len(hand1) == len(hand0) - 1 and all(x in hand0 for x in hand1), f'{hand0} → {hand1}')
    page.screenshot(path=f'{OUT}/battle_touch.png')
    b.close()

    # ── 4. 세로 회전 안내 ──
    b, page, errs = new_page(p, 390, 844, True)
    d = page.evaluate("() => getComputedStyle(document.getElementById('rotate')).display")
    check('JA-04 세로 폰에서 회전 안내가 뜬다', d == 'flex', d)
    page.screenshot(path=f'{OUT}/portrait_rotate.png')
    page.touchscreen.tap(195, 524)
    time.sleep(0.4)
    d = page.evaluate("() => getComputedStyle(document.getElementById('rotate')).display")
    check('JA-04 「세로로 계속하기」로 닫힌다', d == 'none', d)
    page.set_viewport_size({'width': 844, 'height': 390})
    time.sleep(0.4)
    check('가로에서는 안내가 없다', page.evaluate("() => getComputedStyle(document.getElementById('rotate')).display") == 'none')
    check('페이지 오류 없음', not errs, str(errs[:2]))
    b.close()

print(f"{sum(checks)}/{len(checks)} pass")
sys.exit(0 if all(checks) else 1)
