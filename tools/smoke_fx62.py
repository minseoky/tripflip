"""FX62 스모크/캡처: 소모품 칸이 가득 찬 전투 보상(태그 칩·안내줄)·칸 교체 선택·유물/코인 보상·보스 보상. PC·터치. 출력 out/fx62/<prefix>_*.png.
usage: bash tools/fx62_srv.sh start; docker run --rm --network host -v /home/agent/work/tripflip:/w -w /w lunch-pw:1 python3 tools/smoke_fx62.py [BASE] [pc|touch] [before|after]"""
import sys
import time
sys.path.insert(0, '/w/tools')
import fx30_lib
from fx30_lib import session

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://localhost:8358')
ARGS = [a for a in sys.argv[1:] if not a.startswith('http')]
MODE = ARGS[0] if ARGS else 'pc'
PFX = ARGS[1] if len(ARGS) > 1 else 'after'
FAILS = []
FULL = '["ITM_trip_candy","ITM_heal_jelly","ITM_firecracker"]'
FREE = '[null,null,null]'


def check(name, ok, why=''):
    print(('PASS' if ok else 'FAIL'), name, why)
    if not ok:
        FAILS.append(name)


def info(s):
    return s.page.evaluate("() => { const r = window.__tf.ctx.state.run; return { screen: r.screen, items: r.items, item: r.reward && r.reward.item, taken: r.reward && r.reward.taken, pending: r.pending && r.pending.kind }; }")


def reward(s, kind, seed, items, act=1):
    s.js(f"await __ua.node('{kind}', {{ seed: {seed} }}); await __ua.sleep(600); __tf.autoWin(); await __ua.sleep(2200);")
    time.sleep(1.0)
    s.js(f"const r = __tf.ctx.state.run; r.items = {items}; if (r.reward) r.reward.item = 'ITM_clone_jelly'; __tf.scenes.go('reward'); await __ua.sleep(1800);")
    time.sleep(0.8)


def go(s):
    for kind, seed, act in (('combat', 3, 1), ('elite', 3, 1)):
        reward(s, kind, seed, FULL, act)
        st = info(s)
        check(f'{kind}_full', st['screen'] == 'reward' and bool(st['item']), str(st))
        s.shot(f'{PFX}_{kind}_full_{MODE}')
    reward(s, 'combat', 3, FULL)  # 보스처럼 유물 3택1 + 소모품(가득)
    s.js("const r = __tf.ctx.state.run.reward; r.relicAuto = false; r.relics = ['REL_greed_engine', 'REL_monks_calm', 'REL_edge_lord']; r.taken.relic = false; __tf.scenes.go('reward'); await __ua.sleep(1800);")
    time.sleep(0.6)
    s.shot(f'{PFX}_boss3_full_{MODE}')
    reward(s, 'combat', 3, FULL)
    if MODE == 'touch':
        s.click(536, 120, 0.4)
    s.click(536, 120, 0.8)
    st = info(s)
    check('replace_pending', st['pending'] == 'itemReplace', str(st))
    s.shot(f'{PFX}_replace_{MODE}')
    reward(s, 'combat', 3, FREE)
    s.shot(f'{PFX}_combat_free_{MODE}')
    print(s.widgets())
    print('errs', s.errs[:3])
    print('FAILS', FAILS)


orig = fx30_lib.S.__init__


def init(self, page, touch, base, out, tag):
    orig(self, page, touch, base, '/w/out/fx62', tag)


fx30_lib.S.__init__ = init
session(go, BASE, 'smoke', MODE)
sys.exit(1 if FAILS else 0)
