"""FX41 스모크: 코인 툴팁 2단(기본/상세).
PC: 호버=기본, Shift+호버=상세, 가만히 8초=변화 없음.  터치 844×390: 탭=기본(고정)·더블탭=선택·롱프레스=상세 — 전투 손패·보상·상점·주머니(강화 대상)·이벤트 칩.
usage: bash tools/fx41_srv.sh start; docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/smoke_fx41.py [BASE] [pc|touch]
결과 캡처: out/fx41/*.png"""
import sys
import time
sys.path.insert(0, '/w/tools')
from fx41_lib import session, FAILS, verdict, kinds, check_level, reward_setup, cells

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://localhost:8318')
ARGS = [a for a in sys.argv[1:] if not a.startswith('http')]
MODE = ARGS[0] if ARGS else 'pc'


def reward_pc(s):
    for idx, side in enumerate(['left', 'mid', 'right']):
        reward_setup(s, idx)
        c = cells(s)[idx]
        s.move(c['x'], c['y'], 0.6)
        check_level(s, f'reward_{side}_hover_basic', 'basic')
        s.shot(f'fx41_pc_reward_{side}_basic')
        if idx == 2:
            for sec in (1, 2.5, 4, 8):  # 가만히 있어도 하나뿐
                time.sleep(sec - (0 if sec == 1 else {2.5: 1, 4: 2.5, 8: 4}[sec]))
                check_level(s, f'reward_{side}_still_{sec}s', 'basic')
        s.shift_move(c['x'] + 1, c['y'], 0.6)
        check_level(s, f'reward_{side}_shift_detail', 'detail')
        s.shot(f'fx41_pc_reward_{side}_detail')
        s.shift_up()
        s.move(c['x'], c['y'], 0.5)
        check_level(s, f'reward_{side}_shift_release_basic', 'basic')


def reward_touch(s):
    for idx, side in enumerate(['left', 'mid', 'right']):
        reward_setup(s, idx)
        c = cells(s)[idx]
        s.tap(c['x'], c['y'], 0.5)
        check_level(s, f'reward_{side}_tap_basic', 'basic')
        taken = s.page.evaluate("() => !!window.__tf.ctx.state.run.reward.taken.coins")
        verdict(f'reward_{side}_tap_not_picked', not taken)
        s.shot(f'fx41_touch_reward_{side}_basic')
        time.sleep(2.0)
        check_level(s, f'reward_{side}_tap_stays', 'basic')
        s.longpress(c['x'], c['y'], 0.7, 0.5)
        check_level(s, f'reward_{side}_long_detail', 'detail')
        s.shot(f'fx41_touch_reward_{side}_detail')
        s.tap(c['x'], c['y'], 0.5)
        check_level(s, f'reward_{side}_detail_retap_closes', 'none')
        s.dtap(c['x'], c['y'], 0.12, 1.2)
        taken = s.page.evaluate("() => !!window.__tf.ctx.state.run.reward.taken.coins")
        verdict(f'reward_{side}_doubletap_picks', taken)


def battle_setup(s):
    s.js("await __ua.node('combat', {}); await __ua.sleep(2500);")
    for _ in range(20):
        r = s.page.evaluate("() => window.__tf.c1 ? window.__tf.c1.rects().hand.length : 0")
        if r:
            break
        time.sleep(0.5)
    time.sleep(1.0)


def hand(s, i):
    h = s.page.evaluate("() => window.__tf.c1.rects().hand")
    return h[i]['cx'], h[i]['cy']


def sel(s):
    return s.page.evaluate("() => window.__tf.c1.S.sel")


def battle_pc(s):
    battle_setup(s)
    x, y = hand(s, 1)
    s.move(x, y, 0.7)
    check_level(s, 'battle_hover_basic', 'basic')
    s.shot('fx41_pc_battle_basic')
    for sec, gap in ((1, 1), (2.5, 1.5), (4, 1.5), (8, 4)):
        time.sleep(gap)
        check_level(s, f'battle_still_{sec}s', 'basic')
    s.shift_move(x + 1, y, 0.6)
    check_level(s, 'battle_shift_detail', 'detail', need_kw=False)
    s.shot('fx41_pc_battle_detail')
    s.shift_up()
    s.move(x, y, 0.5)
    check_level(s, 'battle_shift_release_basic', 'basic')


def battle_touch(s):
    battle_setup(s)
    x, y = hand(s, 1)
    s.tap(x, y, 0.5)
    check_level(s, 'battle_tap_basic', 'basic')
    verdict('battle_tap_not_selected', sel(s) is None, f'sel={sel(s)}')
    s.shot('fx41_touch_battle_basic')
    time.sleep(2.0)
    check_level(s, 'battle_tap_stays', 'basic')
    s.dtap(x, y, 0.12, 0.6)
    verdict('battle_doubletap_selects', sel(s) is not None, f'sel={sel(s)}')
    s.shot('fx41_touch_battle_selected')
    x2, y2 = hand(s, 2)
    s.longpress(x2, y2, 0.7, 0.5)
    check_level(s, 'battle_long_detail', 'detail', need_kw=False)
    s.shot('fx41_touch_battle_detail')
    s.tap(320, 60, 0.5)
    check_level(s, 'battle_tap_away_closes', 'none')


def buy_label(s):
    return next((w['l'] for w in s.widgets() if w['l'] and w['l'].startswith('구매')), None)


def shop_no_coin_tip(s, name):
    """FX57: 상점 코인은 떠다니는 코인 툴팁이 없다(하단 설명창이 호버·선택을 보여 줌). 키워드 패널(kw)은 설명창 안에 고정이라 허용."""
    tips = s.tips()
    verdict(name, not [t for t in tips if t['kind'] == 'coin'], f'{kinds(tips)}')


def shop_flow(s):
    s.js("await __ua.node('shop', {}); await __ua.sleep(900);")
    x, y = 207 + 70, 96
    if MODE == 'touch':
        # FX54: 한 번 탭 = 선택(구매 버튼 활성), 더블탭 판정 없음. FX57: 길게 누르기 = 하단 설명창 안 상세(떠다니는 툴팁 없음)
        s.tap(x, y, 0.5)
        shop_no_coin_tip(s, 'shop_tap_no_coin_tip')
        verdict('shop_tap_selects', (buy_label(s) or '').startswith('구매 '), f'{buy_label(s)}')
        s.shot('fx41_touch_shop_basic')
        s.longpress(x, y, 0.7, 0.5)
        shop_no_coin_tip(s, 'shop_long_no_coin_tip')
        s.shot('fx41_touch_shop_detail')
    else:
        s.move(x, y, 0.6)
        shop_no_coin_tip(s, 'shop_hover_no_coin_tip')
        s.shot('fx41_pc_shop_basic')
        s.shift_move(x + 1, y, 0.6)
        shop_no_coin_tip(s, 'shop_shift_no_coin_tip')
        s.shot('fx41_pc_shop_detail')
        s.shift_up()
        s.click(x, y, 0.5)
        verdict('shop_click_selects', (buy_label(s) or '').startswith('구매 '), f'{buy_label(s)}')


def pouch_flow(s):
    """휴식 → 면 강화 대상 고르기(주머니 화면)."""
    s.js("await __ua.node('rest', {}); await __ua.sleep(700);")
    s.wclick('면 강화') or s.click(450, 290)
    time.sleep(0.9)
    cx, cy = 24 + 6 + 2 * 56 + 28, 94 + 30
    up_btn = lambda: next((w for w in s.widgets() if w['l'] and '앞면 강화' in w['l']), None)  # noqa: E731
    if MODE == 'touch':
        s.tap(cx, cy, 0.5)
        check_level(s, 'pouch_tap_basic', 'basic')
        s.shot('fx41_touch_pouch_basic')
        s.longpress(cx, cy, 0.7, 0.5)
        check_level(s, 'pouch_long_detail', 'detail', need_kw=False)
        s.shot('fx41_touch_pouch_detail')
        s.tap(320, 20, 0.4)
        s.dtap(cx, cy, 0.12, 0.6)
        w = up_btn()
        verdict('pouch_doubletap_selects', bool(w), 'selected → 앞면 강화 버튼 활성' if w else '버튼 없음')
        s.shot('fx41_touch_pouch_selected')
    else:
        s.move(cx, cy, 0.6)
        check_level(s, 'pouch_hover_basic', 'basic')
        s.shot('fx41_pc_pouch_basic')
        s.shift_move(cx + 1, cy, 0.6)
        check_level(s, 'pouch_shift_detail', 'detail', need_kw=False)
        s.shot('fx41_pc_pouch_detail')
        s.shift_up()


def go(s):
    for fn in ((reward_touch, battle_touch, shop_flow, pouch_flow) if MODE == 'touch' else (reward_pc, battle_pc, shop_flow, pouch_flow)):
        fn(s)
    print('FAILS', FAILS)
    sys.exit(1 if FAILS else 0)


session(go, BASE, 'fx41', MODE)
