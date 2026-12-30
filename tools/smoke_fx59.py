"""FX59 스모크: 상점 소모품 연속 구매 때 코인 진열이 다시 그려지지(깜빡이지) 않음 + 면 강화 1회.
usage: bash tools/fx59_srv.sh start; docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/smoke_fx59.py [BASE] [pc|touch]"""
import sys
import time
sys.path.insert(0, '/w/tools')
import fx30_lib
from fx30_lib import session

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://localhost:8355')
ARGS = [a for a in sys.argv[1:] if not a.startswith('http')]
MODE = ARGS[0] if ARGS else 'pc'
GOLD = next((int(a) for a in ARGS if a.isdigit()), 999)
FAILS = []


def check(name, ok, why=''):
    print(('PASS' if ok else 'FAIL'), name, why)
    if not ok:
        FAILS.append(name)


def run_state(s):
    return s.page.evaluate("() => { const r = window.__tf.ctx.state.run; return { screen: r.screen, gold: r.gold, items: r.items.filter(Boolean).length, up: !!(r.shop && r.shop.upgradeUsed), sold: r.shop ? r.shop.items.filter((i) => i.sold).length : -1 }; }")


def counters(s):
    return s.page.evaluate("() => window.__tf.ctx.shopStats ? window.__tf.ctx.shopStats() : null")


def seq(s, tag, n=3):
    for i in range(n):
        s.shot(f'flicker_{tag}_{MODE}_{i}')


def go(s):
    s.js("await __ua.node('shop', {}); await __ua.sleep(900);")
    s.page.evaluate("(g) => { window.__tf.ctx.state.run.gold = g; }", GOLD)
    time.sleep(0.5)
    s.shot(f'flicker_before_{MODE}')
    c0 = counters(s)
    check('hook_present', c0 is not None, str(c0))
    for k in range(3):
        x = 170 + k * 154 + 74
        s.click(x, 185, 0.3)
        buy = (584, 279)
        s.click(buy[0], buy[1], 0.0)
        seq(s, f'buy{k}', 3)
        time.sleep(0.5)
    st = run_state(s)
    check('three_items_bought', st['sold'] == 3, str(st))
    c1 = counters(s)
    if c0 and c1:
        check('coin_draw_instances_unchanged', c1['coinBuilds'] == c0['coinBuilds'], f'{c0} -> {c1}')
        if GOLD >= 500:  # 돈이 충분하면 다른 칸의 흐림 전환도 시작되지 않는다
            check('dim_starts_unchanged', c1['dimStarts'] == c0['dimStarts'], f'{c0} -> {c1}')
    # 면 강화 1회
    s.page.evaluate("() => { const r = window.__tf.ctx.state.run; r.gold = 999; }")
    info = s.page.evaluate("() => { const r = window.__tf.ctx.state.run; return r.shop.upgradeUsed; }")
    check('upgrade_unused_at_start', info is False, str(info))
    s.click(494, 235, 0.8)  # 면 강화 → 주머니 선택 화면
    s.shot(f'upgrade_pick_{MODE}')
    print('widgets', [w['l'] for w in s.widgets() if w['l']][:20])
    for _ in range(3):  # 첫 코인 카드를 눌러 고르고 앞면 강화
        s.click(110, 120, 0.4)
        if MODE == 'touch':  # 주머니 고르기(강화)는 터치에서 두 번 눌러야 선택(첫 탭은 미리보기) — VER2: 한 번만 누르고 비활성 버튼을 눌러 실패하던 하네스 결함
            s.click(110, 120, 0.4)
        if s.wclick('앞면 강화', 0.9):
            break
    st = run_state(s)
    check('upgrade_used_after', st['up'] is True, str(st))
    s.shot(f'upgrade_after_{MODE}')
    g0 = st['gold']
    s.click(494, 235, 0.6)  # 두 번째 시도: 토스트만, 골드 불변
    s.shot(f'upgrade_second_{MODE}')
    st2 = run_state(s)
    check('second_upgrade_blocked', st2['gold'] == g0 and st2['screen'] == 'shop', str(st2))
    print('FAILS', FAILS)


orig = fx30_lib.S.__init__


def init(self, page, touch, base, out, tag):
    orig(self, page, touch, base, '/w/out/fx59', tag)


fx30_lib.S.__init__ = init
session(go, BASE, 'smoke', MODE)
sys.exit(1 if FAILS else 0)
