"""FX38 스모크: 최악 유물 3종 × 보상 자동/선택형/상점 상세 — 설명이 칩을 덮거나 박스를 넘지 않는지 캡처.
usage: bash tools/fx38_srv.sh start; docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/smoke_fx38.py [BASE] [pc|touch]"""
import sys
import time
sys.path.insert(0, '/w/tools')
import fx30_lib
from fx30_lib import session

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://localhost:8314')
ARGS = [a for a in sys.argv[1:] if not a.startswith('http')]
MODE = ARGS[0] if ARGS else 'pc'
WORST = ['REL_dealer_card', 'REL_time_loop', 'REL_double_or_nothing']
FAILS = []


def check(name, ok, why=''):
    print(('PASS' if ok else 'FAIL'), name, why)
    if not ok:
        FAILS.append(name)


def reward(s, kind, seed):
    s.js(f"await __ua.node('{kind}', {{ seed: {seed} }}); await __ua.sleep(600); __tf.autoWin(); await __ua.sleep(2200);")
    time.sleep(1.2)


def force(s, ids):
    s.page.evaluate("(ids) => { const r = window.__tf.ctx.state.run.reward; r.relics = ids; window.__tf.scenes.go('reward'); }", ids)
    time.sleep(1.2)


def go(s):
    reward(s, 'elite', 7)
    for rid in WORST:
        force(s, [rid])
        s.shot(f'auto_{rid}_{MODE}')
        ws = [w for w in s.widgets() if w['l'] and ('받기' in w['l'] or '받지 않기' in w['l'])]
        check(f'auto_buttons_{rid}', len(ws) == 2, str(ws))
        rc = s.page.evaluate("() => window.__tf.ctx.state.run.reward.relics")
        check(f'auto_forced_{rid}', rc == [rid], str(rc))
    reward(s, 'boss', 7)
    force(s, WORST)
    s.shot(f'pick_worst_{MODE}')
    s.move(530, 130, 0.8)
    s.shot(f'pick_hover_{MODE}')
    # 상점: 최악 유물을 진열 첫 칸에 넣고 상세를 연다
    s.js("await __ua.node('shop', { seed: 7 }); await __ua.sleep(900);")
    for rid in WORST:
        s.page.evaluate("(id) => { const sh = window.__tf.ctx.state.run.shop; sh.relics[0].id = id; sh.relics[0].sold = false; }", rid)
        time.sleep(0.3)
        s.click(550, 66, 0.6)
        s.shot(f'shop_{rid}_{MODE}')


fx30_lib.S.__init__.__defaults__ = None
orig = fx30_lib.S.__init__


def init(self, page, touch, base, out, tag):
    orig(self, page, touch, base, '/w/out/fx38' if fx30_lib.ROOT == '/w' else out.replace('fx30', 'fx38'), tag)


fx30_lib.S.__init__ = init
session(go, BASE, 'smoke', MODE)
print('FAILS', FAILS)
sys.exit(1 if FAILS else 0)
