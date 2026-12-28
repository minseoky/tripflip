"""FX40 스모크: 보상 유물 카드 클릭=수령 — 엘리트 자동 유물, 보스 선택형, 받지 않기(별빛 조각 변화 0), PC·터치.
usage: bash tools/fx40_srv.sh start; docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/smoke_fx40.py [BASE] [pc|touch]"""
import sys
import time
sys.path.insert(0, '/w/tools')
import fx30_lib
from fx30_lib import session

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://localhost:8317')
ARGS = [a for a in sys.argv[1:] if not a.startswith('http')]
MODE = ARGS[0] if ARGS else 'pc'
FAILS = []


def check(name, ok, why=''):
    print(('PASS' if ok else 'FAIL'), name, why)
    if not ok:
        FAILS.append(name)


def state(s):
    return s.page.evaluate("() => { const r = window.__tf.ctx.state.run; return { relics: r.relics.length, gold: r.gold, screen: r.screen, rw: r.reward && { auto: r.reward.relicAuto, taken: r.reward.taken, skipped: !!r.reward.relicSkipped, relics: r.reward.relics } }; }")


def labels(s):
    return [w['l'] for w in s.widgets() if w['l']]


def modal_click(s, label):
    ws = [w for w in s.widgets() if w['l'] and label in w['l']]
    if not ws:
        return False
    w = ws[-1]
    s.click(w['x'] + w['w'] / 2, w['y'] + w['h'] / 2, 0.5)
    return True


def reward(s, kind, seed):
    s.js(f"await __ua.node('{kind}', {{ seed: {seed} }}); await __ua.sleep(600); __tf.autoWin(); await __ua.sleep(2200);")
    time.sleep(1.2)


def card_click(s, x, y):
    """마우스: 클릭 1번=수령. 터치: 첫 탭=강조, 같은 카드 한 번 더=수령."""
    s.click(x, y, 0.5)
    if MODE == 'touch':
        s.shot(f'touch_first_tap_{int(y)}')
        s.click(x, y, 1.0)
    else:
        time.sleep(0.8)


def go(s):
    # 1) 정예 자동 유물: 카드 클릭=수령, [받기] 큰 버튼 없음
    reward(s, 'elite', 7)
    st = state(s)
    check('elite_screen', st['screen'] == 'reward' and st['rw']['auto'], str(st))
    ls = labels(s)
    check('no_take_button', '받기' not in ls and any(l.startswith('받지 않기') for l in ls), str(ls))
    check('skip_label_no_gold', all('+' not in l for l in ls if l.startswith('받지 않기')), str(ls))
    s.move(536, 120)
    s.shot(f'elite_hover_{MODE}')
    n0 = st['relics']
    card_click(s, 536, 120)
    st = state(s)
    check('elite_card_click_takes', st['relics'] == n0 + 1 and st['rw']['taken']['relic'], str(st))
    s.shot(f'elite_taken_{MODE}')
    # 2) 정예: 받지 않기 = 보상 없이 닫힘, 별빛 조각 변화 0
    reward(s, 'elite', 7)
    st = state(s)
    n0, g0 = st['relics'], st['gold']
    s.wclick('받지 않기')
    time.sleep(0.5)
    s.shot(f'elite_confirm_{MODE}')
    modal_click(s, '받지 않기')
    time.sleep(0.8)
    st = state(s)
    check('elite_skipped_no_gold', st['rw']['skipped'] and st['relics'] == n0 and st['gold'] == g0, str(st))
    s.shot(f'elite_skipped_{MODE}')
    # 3) 보스 선택형: 카드 클릭=수령
    reward(s, 'boss', 7)
    st = state(s)
    check('boss_screen', st['screen'] == 'reward' and st['rw'] and not st['rw']['auto'] and len(st['rw']['relics']) > 0, str(st))
    s.shot(f'boss_pick_{MODE}')
    n0 = st['relics']
    card_click(s, 536, 118)
    st = state(s)
    check('boss_card_click_takes', st['relics'] == n0 + 1 and st['rw']['taken']['relic'], str(st))
    s.shot(f'boss_taken_{MODE}')
    # 4) 보스 받지 않기
    reward(s, 'boss', 9)
    st = state(s)
    n0, g0 = st['relics'], st['gold']
    s.wclick('받지 않기')
    time.sleep(0.5)
    modal_click(s, '받지 않기')
    time.sleep(0.8)
    st = state(s)
    check('boss_skipped_no_gold', st['rw']['skipped'] and st['relics'] == n0 and st['gold'] == g0, str(st))


fx30_lib.S.__init__.__defaults__ = None
orig = fx30_lib.S.__init__


def init(self, page, touch, base, out, tag):
    orig(self, page, touch, base, '/w/out/fx40' if fx30_lib.ROOT == '/w' else out.replace('fx30', 'fx40'), tag)


fx30_lib.S.__init__ = init
session(go, BASE, 'smoke', MODE)
print('FAILS', FAILS)
sys.exit(1 if FAILS else 0)
