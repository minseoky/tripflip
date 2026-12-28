"""FX42 스모크: 시간으로 상세가 커지지 않는다. PC 호버 10초 정지=툴팁·키워드 패널 수·크기 불변 / Shift 로만 확장 / 터치 롱프레스 확장·탭으로 닫힘.
usage: bash tools/fx42_srv.sh start; docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/smoke_fx42.py [BASE] [pc|touch]
결과 캡처: out/fx42/*.png"""
import sys
import time
sys.path.insert(0, '/w/tools')
from fx41_lib import session, verdict, FAILS, kinds, check_level

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://localhost:8319')
ARGS = [a for a in sys.argv[1:] if not a.startswith('http')]
MODE = ARGS[0] if ARGS else 'pc'


def sig(s):
    return [(t['kind'], t['w'], t['h']) for t in sorted(s.tips(), key=lambda t: t['kind'])]


def battle_setup(s):
    s.out = s.out.replace('fx41', 'fx42')
    s.js("await __ua.node('combat', {}); await __ua.sleep(2500);")
    for _ in range(20):
        if s.page.evaluate("() => window.__tf.c1 ? window.__tf.c1.rects().hand.length : 0"):
            break
        time.sleep(0.5)
    time.sleep(1.0)
    h = s.page.evaluate("() => window.__tf.c1.rects().hand")
    return h[1]['cx'], h[1]['cy']


def pc(s):
    x, y = battle_setup(s)
    s.move(x, y, 0.4)
    base = sig(s)
    verdict('hover_has_tip', any(k == 'coin' for k, _, _ in base), str(base))
    t0 = time.time()
    for sec in (0.2, 1, 2.5, 4, 10):
        time.sleep(max(0, sec - (time.time() - t0)))
        verdict(f'still_{sec}s_unchanged', sig(s) == base, f'{sig(s)} vs {base}')
    s.shot('fx42_pc_still_10s')
    s.shift_move(x + 1, y, 0.6)
    check_level(s, 'shift_detail', 'detail', need_kw=False)
    s.shot('fx42_pc_shift_detail')
    d = sig(s)
    time.sleep(4)
    verdict('shift_still_stable', sig(s) == d, f'{sig(s)} vs {d}')
    s.shift_up()
    s.move(x, y, 0.5)
    verdict('shift_release_basic', sig(s) == base, f'{sig(s)}')


def touch(s):
    x, y = battle_setup(s)
    s.tap(x, y, 0.5)
    base = sig(s)
    time.sleep(8)
    verdict('touch_tap_still_8s', sig(s) == base, f'{sig(s)} vs {base}')
    s.shot('fx42_touch_basic')
    s.longpress(x, y, 0.7, 0.5)
    check_level(s, 'touch_long_detail', 'detail', need_kw=False)
    s.shot('fx42_touch_detail')
    s.tap(x, y, 0.5)
    check_level(s, 'touch_retap_closes', 'none')


def go(s):
    (touch if MODE == 'touch' else pc)(s)
    print('FAILS', FAILS)
    sys.exit(1 if FAILS else 0)


session(go, BASE, 'fx42', MODE)
