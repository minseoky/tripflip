"""FX26 캡처: 첫 전투 최소 화면·손패 위험 배지·툴팁 풀어쓰기·동시 P2 1개·코인 상세 기호 해설. PC(1280x720)·터치(844x390).
usage: bash tools/fx26_srv.sh start; docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/fx26_shots.py [BASE]"""
import os
import sys
import time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import c1_lib
from c1_lib import C1
from playwright.sync_api import sync_playwright

c1_lib.BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://localhost:8292')
OUT = '/w/out/fx26' if os.path.isdir('/w') else os.path.abspath('out/fx26')
os.makedirs(OUT, exist_ok=True)
c1_lib.OUT = OUT

STATE = "() => window.__tf.fx26.state()"
OFFER = "() => window.__tf.fx26.offer([{ t: 'jackpot' }])"
PUSH = "() => { window.__tf.scenes.push('coinDetail',{ coinId: 'BAS_jab' }); }"
SEEN = "() => window.__tf.state.patchSettings({ tutorialV2Seen: true, tutorialHints: true })"


def run(w, h, touch, tag, p):
    br = p.chromium.launch()
    ctx = br.new_context(viewport={'width': w, 'height': h}, has_touch=touch, is_mobile=touch, bypass_csp=True)
    page = ctx.new_page()
    c = C1(page)
    c.boot(tutorial=True)  # 해설 카드는 켠 채(디버그 억제 해제)
    page.evaluate(SEEN)
    c.start_battle()
    time.sleep(1.0)
    c.shot(f'{tag}_first_battle')
    print(tag, 'first', page.evaluate(STATE))
    c.click(547, 240)  # 해설 카드 닫기(알겠어)
    time.sleep(0.6)
    c.shot(f'{tag}_first_battle_clean')
    c.click(285, 312)  # 코인 하나 고르기 → 막대 + 배지
    time.sleep(0.5)
    c.shot(f'{tag}_badge_sel')
    c.move(325, 312)
    time.sleep(1.0)
    c.shot(f'{tag}_badge_hover')
    page.keyboard.press('Escape')  # 선택 해제
    c.move(330, 262)
    page.evaluate(OFFER)  # 한 줄 힌트(처음 일어난 사건) → 툴팁이 이기면 힌트는 쉰다
    time.sleep(0.5)
    st1 = page.evaluate(STATE)
    c.shot(f'{tag}_hint_line')
    c.move(436, 190)
    time.sleep(1.0)
    st2 = page.evaluate(STATE)
    c.shot(f'{tag}_p2_tooltip_wins')
    print(tag, 'hint', st1, '| tooltip', st2)
    page.evaluate(PUSH)
    time.sleep(0.8)
    c.shot(f'{tag}_coindetail_guide_open')
    print(tag, 'errors', [e for e in c.errors if '404' not in e][:3])
    br.close()


with sync_playwright() as p:
    run(1280, 720, False, 'pc', p)
    run(844, 390, True, 'touch', p)
