"""FX61 캡처: 조건부 면 세 구간 색(하늘·회색·살구) — 보상·상점 하단·도감·휴식 강화 선택·전투 손패. out/fx61/after_{pc,touch}_*.png
usage: docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 -u tools/fx61_shots.py [BASE] [pc|touch]"""
import sys
import time
sys.path.insert(0, '/w/tools')
from fx41_lib import session

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://localhost:8357')
MODE = next((a for a in sys.argv[1:] if a in ('pc', 'touch')), 'pc')
TAG = f'after_{MODE}'
BATCH1 = ['ZIZ_pulse', 'NUL_void_drum', 'COM_ash_broom']
BATCH2 = ['UNC_thermostat', 'COM_cold_ashes', 'ZIZ_zigzag']
NAMES = {'ZIZ_pulse': '전기 펄스', 'NUL_void_drum': '먹통 북', 'COM_ash_broom': '재 빗자루', 'UNC_thermostat': '온도 조절기', 'COM_cold_ashes': '식은 재', 'ZIZ_zigzag': '지그재그 번개'}


def reward(s, coins, name):
    s.js("await __ua.node('combat', {}); __ua.tf().autoWin(); await __ua.sleep(900);"
         f"__ua.tf().ctx.state.run.reward.coins = {coins!r}; __ua.tf().scenes.go('reward'); await __ua.sleep(900);")
    s.shot(f'{TAG}_{name}')
    cs = s.page.evaluate("() => { const c = window.__tf.scenes.current(); return c && c.scene.debugCells ? c.scene.debugCells() : []; }")
    if cs:
        c = cs[1]
        if s.touch:
            s.tap(c['x'], c['y'], 0.6)
        else:
            s.move(c['x'], c['y'], 0.6)
        s.shot(f'{TAG}_{name}_tip')


def go(s):
    s.out = f'{s.out.rsplit("/", 1)[0]}/fx61'
    reward(s, BATCH1, 'reward1')
    reward(s, BATCH2, 'reward2')
    # 상점 하단 패널
    s.js("await __ua.node('shop', {gold: 400}); await __ua.sleep(600);"
         f"const sh = __ua.tf().ctx.state.run.shop; const ids = {BATCH1 + BATCH2[:2]!r}; sh.coins.forEach((c, i) => {{ c.id = ids[i]; }}); __ua.tf().scenes.go('shop'); await __ua.sleep(900);")
    for i in (0, 1, 2, 4):
        x, y = 172 + 11 + 24 + i * 60, 54 + 40
        if s.touch:
            s.tap(x, y, 0.6)
        else:
            s.move(x, y, 0.6)
        s.shot(f'{TAG}_shop{i}')
    # 주머니·휴식·전투: 주머니 앞에 조건부 코인을 넣는다
    print('pouch', s.js("const p = __ua.tf().ctx.state.run.pouch; return JSON.stringify(p).slice(0, 300)"))
    s.js("await __ua.node('rest', {}); await __ua.sleep(600);"
         f"const r = __ua.tf().ctx.state.run; const base = r.pouch.cards; const mk = (id, i) => ({{ inst: 'fx61_' + i, id, up: {{ H: 0, T: 0 }}, merged: false }}); "
         f"const add = {BATCH1 + BATCH2!r}.map(mk); base.splice(0, 0, ...add); await __ua.sleep(200);")
    s.wclick('면 강화') or s.click(450, 290)
    time.sleep(0.9)
    s.shot(f'{TAG}_rest_pick')
    for i in range(0, 6):
        x, y = 24 + 6 + (i % 10) * 56 + 28, 94 + 30 + (i // 10) * 60
        s.click(x, y, 0.6)
        if i in (0, 1, 2, 3):
            s.shot(f'{TAG}_rest_sel{i}')
    s.wclick('앞면 강화', 0.5)
    s.shot(f'{TAG}_rest_result')
    # 도감
    q = {'q': ''}
    s.page.on('dialog', lambda d: d.accept(q['q']))
    s.js(f"__ua.tf().ctx.state.codex({{ coins: {BATCH1 + BATCH2!r} }}); __ua.tf().scenes.go('codex'); await __ua.sleep(800);")
    for cid in ('NUL_void_drum', 'COM_cold_ashes'):
        q['q'] = NAMES[cid]
        s.click(441, 49, 0.5)
        time.sleep(0.5)
        s.shot(f'{TAG}_codex_{cid}')
    # 전투 손패
    s.js("await __ua.node('combat', {}); await __ua.sleep(1500);"
         "await __ua.sleep(100);")
    s.shot(f'{TAG}_battle')


session(go, BASE, TAG, MODE)
