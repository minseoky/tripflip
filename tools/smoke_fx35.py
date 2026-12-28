"""FX35 스모크: 강화(+/++)·합성(◆) 표기가 주머니·상점·전투(손패)·휴식·이벤트 칩에서 보이는지 캡처.
usage: (서버 8311) docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/smoke_fx35.py [BASE] [pc|touch]
검증: 렌더 후 window.__tf.coinNames(코인 이름 그리기 기록)에 접미·마크가 실제로 그려졌는지 + 캡처 파일은 Read 로 눈 확인."""
import sys
import time
sys.path.insert(0, '/w/tools')
import fx30_lib
from fx30_lib import S
from playwright.sync_api import sync_playwright

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://localhost:8311')
ARGS = [a for a in sys.argv[1:] if not a.startswith('http')]
MODE = ARGS[0] if ARGS else 'pc'
FAILS = []
OUT = f'{fx30_lib.ROOT}/out/fx35'

SETUP = """
await __ua.newRun({ species: 'SP_glim', gold: 400, pouch: ['BAS_jab','BAS_jab','BAS_jab','BAS_jab','BAS_shell','BAS_shell','BAS_shell','BAS_shell','BAS_jab','BAS_shell'] });
const run = __ua.tf().ctx.state.run;
const c = run.pouch.cards;
c[0].up = { H: 1, T: 0 };
c[1].up = { H: 0, T: 1 };
c[2].up = { H: 1, T: 1 };
c[3].up = { H: 1, T: 1 }; c[3].merged = true;
c[5].up = { H: 1, T: 1 }; c[5].merged = true;
c[6].up = { H: 1, T: 0 };
__ua.tf().ctx.state.commitRun(run);
"""


def check(name, cond, why=''):
    print(('PASS' if cond else 'FAIL'), name, why)
    if not cond:
        FAILS.append(name)


def go(s):
    s.js(SETUP)
    # 주머니(주머니 화면)
    s.js("__ua.tf().scenes.go('runMap'); await __ua.sleep(400); __ua.tf().scenes.push('pouchView', { mode: 'view' }); await __ua.sleep(900);")
    s.shot(f'pouch_{MODE}')
    s.click(60, 130, 0.5)
    s.shot(f'pouch_sel_{MODE}')
    s.wclick('닫기', 0.6)
    s.click(225, 130 + 8, 0.7)
    s.shot(f'pouch_merged_{MODE}')
    s.wclick('닫기', 0.6)
    s.move(225, 138, 0.7)
    s.shot(f'pouch_hover_{MODE}')
    s.js("__ua.tf().scenes.pop && __ua.tf().scenes.pop(); await __ua.sleep(300);")
    # 상점 → 면 강화 서비스(내 코인 목록)
    s.js(SETUP)
    s.js("await __ua.node('shop', { keep: true }); await __ua.sleep(900);")
    s.shot(f'shop_{MODE}')
    s.wclick('면 강화', 1.0)
    s.shot(f'shop_upgrade_{MODE}')
    # 휴식 → 강화 선택
    s.js(SETUP)
    s.js("await __ua.node('rest', { keep: true }); await __ua.sleep(900);")
    s.wclick('면 강화') or s.click(450, 290)
    time.sleep(0.9)
    s.shot(f'rest_pick_{MODE}')
    s.click(60, 130, 0.5)
    s.wclick('앞면 강화', 0.6)
    time.sleep(0.9)
    s.shot(f'rest_result_{MODE}')
    # 전투(손패)
    s.js(SETUP)
    s.js("await __ua.node('combat', { keep: true }); await __ua.sleep(1800);")
    s.shot(f'battle_{MODE}')
    s.move(320, 300, 0.6)
    s.shot(f'battle_hover_{MODE}')
    # 이벤트 칩
    s.js(SETUP)
    s.js("await __ua.event('EV_forge_of_faces', 0, { keep: true }); await __ua.sleep(900);")
    s.shot(f'event_{MODE}')
    print('errors', s.errs[:5])
    check('console errors', not s.errs)


def main():
    touch = MODE == 'touch'
    with sync_playwright() as p:
        br = p.chromium.launch()
        vw, vh = (844, 390) if touch else (1280, 720)
        ctx = br.new_context(viewport={'width': vw, 'height': vh}, has_touch=touch, is_mobile=touch, bypass_csp=True)
        page = ctx.new_page()
        s = S(page, touch, BASE, OUT, f'fx35_{MODE}')
        s.boot()
        go(s)
        br.close()


main()
print('FAILS', FAILS)
sys.exit(1 if FAILS else 0)
