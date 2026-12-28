"""FX33 스모크: 조건 면 "조건 ▶ 성공 or 실패" 두 줄 레이아웃·구간 색·잘림 없음.
보상 선택창에 먹통 북·천둥 박수·재 빗자루(소멸)를 올려 기본(호버)·상세(Shift/롱프레스) 툴팁을 캡처한다. PC 1280×720 · 터치 844×390.
usage: bash tools/fx33_srv.sh start; docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/smoke_fx33.py [BASE] [pc|touch]
결과 캡처: out/fx33/*.png"""
import sys
import time
sys.path.insert(0, '/w/tools')
import fx41_lib as L
from fx41_lib import S, session, verdict, cells, check_level, FAILS

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://localhost:8309')
ARGS = [a for a in sys.argv[1:] if not a.startswith('http')]
MODE = ARGS[0] if ARGS else 'pc'
COINS = ['NUL_void_drum', 'ZIZ_thunderclap', 'COM_ash_broom']


def setup(s):
    s.out = f'{L.ROOT}/out/fx33'
    s.js("await __ua.node('combat', {}); __ua.tf().autoWin(); await __ua.sleep(900);"
         f"__ua.tf().ctx.state.run.reward.coins = {COINS!r}; __ua.tf().scenes.go('reward'); await __ua.sleep(900);")


def run(s):
    setup(s)
    cs = cells(s)
    verdict('reward_cells', len(cs) >= 3, str(len(cs)))
    for i, name in enumerate(['void_drum', 'thunderclap', 'ash_broom']):
        c = cs[i]
        if s.touch:
            s.tap(c['x'], c['y'], 0.5)
        else:
            s.move(c['x'], c['y'], 0.6)
        check_level(s, f'{name}_basic', 'basic')
        s.shot(f'fx33_{MODE}_{name}_basic')
        if s.touch:
            s.longpress(c['x'], c['y'], 0.7, 0.5)
        else:
            s.shift_move(c['x'] + 1, c['y'], 0.6)
        check_level(s, f'{name}_detail', 'detail', need_kw=False)
        s.shot(f'fx33_{MODE}_{name}_detail')
        if not s.touch:
            s.shift_up()
    s.shot(f'fx33_{MODE}_reward_cards')


session(run, BASE, 'fx33', MODE)
print('FAILS', FAILS)
sys.exit(1 if FAILS else 0)
