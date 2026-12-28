"""FX41 보조 캡처: 도움말(Shift·길게 누르기 안내 줄), 첫 사용 토스트, 이벤트 코인 칩(탭=기본·길게=상세).
usage: docker run ... python3 tools/fx41_shots.py [BASE] [pc|touch]"""
import sys
import time
sys.path.insert(0, '/w/tools')
from fx41_lib import session, check_level, FAILS

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://localhost:8318')
ARGS = [a for a in sys.argv[1:] if not a.startswith('http')]
MODE = ARGS[0] if ARGS else 'pc'


def go(s):
    s.js("__ua.tf().scenes.push('help'); await __ua.sleep(900);")
    s.shot(f'fx41_{MODE}_help')
    s.js("__ua.tf().scenes.pop && __ua.tf().scenes.pop(); await __ua.sleep(300);")
    # 이벤트 결과의 코인 칩
    s.js("await __ua.event('EV_spore_cloud', 0); await __ua.sleep(1400);")
    s.shot(f'fx41_{MODE}_event_result')
    chips = s.page.evaluate("() => window.__tf.tipTargets().filter(t => String(t.key).startsWith('ev_coin'))")
    print('chips', chips)
    if chips:
        c = chips[0]
        x, y = c['x'] + (c['w'] >> 1), c['y'] + (c['h'] >> 1)
        if MODE == 'touch':
            s.tap(x, y, 0.5)
            check_level(s, 'event_chip_tap_basic', 'basic')
            s.shot('fx41_touch_event_chip_basic')
            s.longpress(x, y, 0.7, 0.5)
            check_level(s, 'event_chip_long_detail', 'detail', need_kw=False)
            s.shot('fx41_touch_event_chip_detail')
        else:
            s.move(x, y, 0.6)
            check_level(s, 'event_chip_hover_basic', 'basic')
            s.shot('fx41_pc_event_chip_basic')
            s.shift_move(x + 1, y, 0.6)
            check_level(s, 'event_chip_shift_detail', 'detail', need_kw=False)
            s.shot('fx41_pc_event_chip_detail')
            s.shift_up()
    print('FAILS', FAILS)
    sys.exit(1 if FAILS else 0)


session(go, BASE, 'shots', MODE)
