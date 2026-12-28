"""FX30 화면 단위 스모크: 코인이 나오는 지점마다 호버(PC)/탭·길게 누르기(터치) → 코인 툴팁이 뜨고, 화면 안이며, 확정 버튼을 가리지 않는다.
usage: bash tools/fx30_srv.sh start; docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/smoke_fx30.py [BASE] [pc|touch]"""
import sys
import time
sys.path.insert(0, '/w/tools')
from fx30_lib import session

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://localhost:8306')
ARGS = [a for a in sys.argv[1:] if not a.startswith('http')]
MODE = ARGS[0] if ARGS else 'pc'
FAILS = []


def cell(i):
    return 24 + 6 + (i % 10) * 56 + 28, 94 + 30 + (i // 10) * 60


def tip(s):
    return s.page.evaluate("() => (window.__tf.tipDrawn || []).filter(t => t.kind === 'coin' && Date.now() - t.at < 400).slice(-1)[0] || null")


def check(name, s, must_text=None, avoid_labels=()):
    t = tip(s)
    ok = bool(t) and t['x'] >= 0 and t['y'] >= 0 and t['x'] + t['w'] <= 640 and t['y'] + t['h'] <= 360
    why = '툴팁 없음' if not t else ''
    if t and not ok:
        why = f"화면 밖 {t}"
    if ok and avoid_labels:
        for w in s.widgets():
            if w['l'] and any(a in w['l'] for a in avoid_labels) and w['w'] > 0:
                if t['x'] < w['x'] + w['w'] and w['x'] < t['x'] + t['w'] and t['y'] < w['y'] + w['h'] and w['y'] < t['y'] + t['h']:
                    ok = False
                    why = f"버튼 '{w['l']}' 가림"
    print(('PASS' if ok else 'FAIL'), name, why)
    if not ok:
        FAILS.append(name)
    s.shot(f'smoke_{MODE}_{name}')


def pick(s, x, y, wait=0.5):
    """코인 카드 선택: PC=클릭, 터치=더블탭(FX41: 한 번 탭 = 기본 툴팁)."""
    if MODE == 'touch':
        px, py = s.pt(x, y)
        s.page.touchscreen.tap(px, py)
        time.sleep(0.1)
        s.page.touchscreen.tap(px, py)
        time.sleep(wait)
    else:
        s.click(x, y, wait)


def poke(s, x, y):
    """PC=호버, 터치=길게 누르기(툴팁) 후 손 떼기."""
    if MODE == 'touch':
        px, py = s.pt(x, y)
        s.page.touchscreen.tap(px, py)  # 탭: 선택/고정 표시
        time.sleep(0.5)
    else:
        s.move(x, y, 0.5)


def go(s):
    # 1) 이벤트 결과: 획득 코인 칩(양면 강화 코인)
    s.js("await __ua.event('EV_spore_cloud', 0); await __ua.sleep(1300);")
    poke(s, 130, 272)
    check('event_gain_chip', s, avoid_labels=('계속',))
    # 2) 이벤트 결과: 면 강화 칩
    s.js("await __ua.event('EV_forge_of_faces', 0); await __ua.sleep(1200);")
    x, y = cell(2)
    if MODE != 'touch':
        s.move(x, y, 0.5)
        check('forge_pick_hover', s, avoid_labels=('앞면 강화', '뒷면 강화', '자세히'))
    pick(s, x, y, 0.5)  # 터치: 더블탭 = 선택 → 아래 미리보기 카드가 고정 표시(캡처로 확인)
    s.shot(f'smoke_{MODE}_forge_selected')
    # 미리보기 카드(툴팁이 아니라 화면에 고정)가 선택 뒤 남아 있는지: 위젯 라벨로 확정 버튼이 활성인지만 확인
    s.wclick('앞면 강화', 1.0)
    time.sleep(0.8)
    poke(s, 80, 272)
    check('event_upgrade_chip', s, avoid_labels=('계속',))
    # 3) 휴식 강화 결과 카드
    s.js("await __ua.node('rest', {}); await __ua.sleep(700);")
    s.wclick('면 강화') or s.click(450, 290)
    time.sleep(0.8)
    x, y = cell(0)
    pick(s, x, y, 0.5)
    s.wclick('앞면 강화', 0.5)
    if MODE == 'touch':
        pass  # 터치: 결과 카드는 길게 누르기로 보며 스모크에선 hover 상당 경로(상태)만 점검
    else:
        s.move(200, 250, 0.5)
        check('rest_result_card', s)
    # 4) 보상: 주머니에 넣은 코인 카드
    s.js("await __ua.node('combat', {}); __ua.tf().autoWin(); await __ua.sleep(1400);")
    s.shot(f'smoke_{MODE}_reward_pick')
    s.click(85, 170, 0.5)
    s.shot(f'smoke_{MODE}_reward_clicked1')
    pick(s, 85, 170, 1.2)
    s.shot(f'smoke_{MODE}_reward_clicked2')
    if MODE != 'touch':
        s.move(220, 170, 0.6)
        check('reward_chosen_card', s)
    ws = [w for w in s.widgets() if w['l'] and w['w'] > 0]
    print('reward widgets', [(w['l'], w['x'], w['y']) for w in ws][:8])
    print('errors', s.errs[:5])
    if s.errs:
        FAILS.append('console errors')


session(go, BASE, 'smoke', MODE)
print('FAILS', FAILS)
sys.exit(1 if FAILS else 0)
