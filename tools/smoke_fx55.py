"""FX55 스모크: 보상 유물 수령 → 유물 줄로 날아 들어가는 연출·카드 제거·이중 수령 불가. PC·터치, 연속 프레임 out/fx55/seq_*.png.
usage: bash tools/fx55_srv.sh start; docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/smoke_fx55.py [BASE] [pc|touch]"""
import sys
import time
sys.path.insert(0, '/w/tools')
import fx30_lib
from fx30_lib import session

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://localhost:8351')
ARGS = [a for a in sys.argv[1:] if not a.startswith('http')]
MODE = ARGS[0] if ARGS else 'pc'
FAILS = []


def check(name, ok, why=''):
    print(('PASS' if ok else 'FAIL'), name, why)
    if not ok:
        FAILS.append(name)


def state(s):
    return s.page.evaluate("() => { const r = window.__tf.ctx.state.run; return { relics: r.relics.length, screen: r.screen, rw: r.reward && { auto: r.reward.relicAuto, taken: r.reward.taken, n: r.reward.relics.length } }; }")


def reward(s, kind, seed):
    s.js(f"await __ua.node('{kind}', {{ seed: {seed} }}); await __ua.sleep(600); __tf.autoWin(); await __ua.sleep(2200);")
    time.sleep(1.2)


def seq(s, tag, n=7):
    for i in range(n):
        s.shot(f'seq_{tag}_{MODE}_{i}')


def go(s):
    for kind, seed, x, y, auto in (('elite', 7, 536, 120, True), ('boss', 7, 536, 118, False)):
        reward(s, kind, seed)
        st = state(s)
        check(f'{kind}_screen', st['screen'] == 'reward' and st['rw']['auto'] == auto, str(st))
        n0 = st['relics']
        s.shot(f'seq_{kind}_{MODE}_before')
        if MODE == 'touch':
            s.click(x, y, 0.3)
        s.click(x, y, 0.0)
        st = state(s)
        check(f'{kind}_state_immediate', st['relics'] == n0 + 1 and st['rw']['taken']['relic'], str(st))
        s.click(x, y, 0.0)  # 연타
        s.click(x, y, 0.0)
        seq(s, kind)
        time.sleep(0.9)
        s.shot(f'seq_{kind}_{MODE}_after')
        st = state(s)
        check(f'{kind}_no_double', st['relics'] == n0 + 1, str(st))
    print('FAILS', FAILS)


fx30_lib.S.__init__.__defaults__ = None
orig = fx30_lib.S.__init__


def init(self, page, touch, base, out, tag):
    orig(self, page, touch, base, '/w/out/fx55', tag)


fx30_lib.S.__init__ = init
session(go, BASE, 'smoke', MODE)
sys.exit(1 if FAILS else 0)
