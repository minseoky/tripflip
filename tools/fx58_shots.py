"""FX58 캡처: 휴식 강화 선택(전/후)·결과 카드. usage: docker run ... python3 tools/fx58_shots.py BASE tag pc|touch  (결과는 out/fx30 → out/fx58 로 복사)"""
import sys
import time
sys.path.insert(0, '/w/tools')
from fx30_lib import session

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://localhost:8354')
ARGS = [a for a in sys.argv[1:] if not a.startswith('http')]
TAG = ARGS[0] if ARGS else 'after'
MODE = ARGS[1] if len(ARGS) > 1 else 'pc'


def cell(i):
    return 24 + 6 + (i % 10) * 56 + 28, 94 + 30 + (i // 10) * 60


def go(s):
    touch = MODE == 'touch'
    s.js("await __ua.node('rest', {}); await __ua.sleep(700);")
    s.wclick('면 강화') or s.click(450, 290)
    time.sleep(0.9)
    s.shot(f'fx58_{TAG}_{MODE}_pick')
    for i in range(0, 6):
        x, y = cell(i)
        s.click(x, y, 0.6)
        s.shot(f'fx58_{TAG}_{MODE}_sel{i}')
    s.wclick('앞면 강화', 0.5)
    s.shot(f'fx58_{TAG}_{MODE}_result')


session(go, BASE, TAG, MODE)
