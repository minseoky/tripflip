"""FX30 재현/전후 캡처. usage: docker run ... python3 tools/fx30_shots.py BASE tag pc|touch"""
import sys
import time
sys.path.insert(0, '/w/tools')
from fx30_lib import session

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://localhost:8306')
ARGS = [a for a in sys.argv[1:] if not a.startswith('http')]
TAG = ARGS[0] if ARGS else 'before'
MODE = ARGS[1] if len(ARGS) > 1 else 'pc'


def cell(i):
    return 24 + 6 + (i % 10) * 56 + 28, 94 + 30 + (i // 10) * 60


def go(s):
    def n(x):
        return f'{TAG}_{MODE}_{x}'
    touch = MODE == 'touch'
    # ① 이벤트 결과의 획득 코인(양면 강화 코인) — 칩 위에 호버/탭
    s.js("await __ua.event('EV_spore_cloud', 0); await __ua.sleep(1200);")
    time.sleep(0.5)
    s.shot(n('event_result'))
    if touch:
        s.click(130, 272)
    else:
        s.move(130, 272)
    s.shot(n('event_result_hover'))
    # ② 면 강화(이벤트 대장간) — 코인 고르기 → 면 고르기
    s.js("await __ua.event('EV_forge_of_faces', 0); await __ua.sleep(1200);")
    s.shot(n('forge_pick'))
    x, y = cell(2)
    if not touch:
        s.move(x, y)
        s.shot(n('forge_hover'))
    s.click(x, y, 0.6)
    s.shot(n('forge_selected'))
    # 확정(앞면 강화) → 결과 칩
    s.wclick('앞면 강화', 1.2)
    time.sleep(1.0)
    s.shot(n('forge_result'))
    if touch:
        s.click(80, 272)
    else:
        s.move(80, 272)
    s.shot(n('forge_result_hover'))
    # ③ 휴식 강화
    s.js("await __ua.node('rest', {}); await __ua.sleep(700);")
    s.wclick('면 강화') or s.click(450, 290)
    time.sleep(0.9)
    s.shot(n('rest_upgrade_pick'))
    x, y = cell(0)
    if not touch:
        s.move(x, y)
    s.click(x, y, 0.6)
    s.shot(n('rest_upgrade_selected'))
    s.wclick('앞면 강화', 0.5)
    s.shot(n('rest_result'))
    if touch:
        s.click(200, 250)
    else:
        s.move(200, 250)
    s.shot(n('rest_result_hover'))


session(go, BASE, TAG, MODE)
