"""FX34 스모크: 코인 툴팁과 지연 등장 키워드 패널이 서로·핵심 정보를 가리지 않는다(시간 경과 0.2/1/2.5/4초).
전투: 판 위 코인 1·3·5장 × 앞/뒤 × (왼/가운데/오른쪽 코인) × (강화·저주·키워드 면이 섞인 주머니) × 기본/상세 × 손패·판·정산 중, PC 1280×720 / 터치 844×390.
usage: bash tools/fx34_srv.sh start; docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/smoke_fx34.py [BASE] [pc|touch] [--tag before|after]
결과 캡처: out/fx34/<tag>_*.png · 표준출력 PASS/FAIL · 위반 있으면 종료코드 1"""
import sys
import time
sys.path.insert(0, '/w/tools')
import fx34_lib as L
from fx34_lib import session, FAILS, timeline, battle_with_table

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://localhost:8310')
ARGS = [a for a in sys.argv[1:] if not a.startswith('http') and not a.startswith('--')]
MODE = ARGS[0] if ARGS else 'pc'
TAG = sys.argv[sys.argv.index('--tag') + 1] if '--tag' in sys.argv else 'after'
POUCH = ['UNC_venom_pin', 'CUR_hot_coal', 'GLM_halo', 'BAS_jab', 'MOG_spore_bomb', 'UNC_venom_pin', 'UNC_triple_threat', 'CAR_claw', 'GLM_comet', 'BAS_penny']


def open_battle(s, n):
    # 첫·둘째 전투의 키워드 게이트(FX26)를 넘긴 프로필 — 실제 플레이에서 지연 패널이 뜨는 조건
    s.js("const m = await import('/src/client/explain/schedule.js'); const tf = __ua.tf();"
         " for (const id of ['firstBattle', 'secondBattle']) { tf.ctx.state.patchSettings(m.hintSeenPatch(tf.ctx.state.settings, id)); }")
    s.js(f"await __ua.newRun({{pouch: {POUCH!r}}}); const run = __ua.tf().ctx.state.run;"
         " run.pouch.cards[0].up = {H: 1, T: 1}; run.pouch.cards[2].up = {H: 1, T: 0}; __ua.tf().ctx.state.commitRun(run);"
         " await __ua.node('combat', {keep: true}); await __ua.sleep(2500);")
    for _ in range(20):
        if s.page.evaluate("() => window.__tf.c1 ? window.__tf.c1.rects().hand.length : 0"):
            break
        time.sleep(0.5)
    s.page.evaluate("() => window.__tf.c1.skip()")
    time.sleep(0.8)
    got = 0
    for i in range(n):
        ok = s.page.evaluate("""async ([face]) => {
          const c = window.__tf.c1; const h = c.rects().hand[0]; if (!h) return false;
          c.force({ inst: h.inst, face, bust: false }); c.throwCoin(h.inst); return true; }""", ['H' if i % 2 == 0 else 'T'])
        if not ok:
            break
        for _ in range(40):
            time.sleep(0.25)
            st = s.page.evaluate("() => window.__tf.c1.state()")
            if not st['busy'] and not st['flights'] and not st['resolving']:
                break
        got = s.page.evaluate("() => window.__tf.c1.state().table")
        s.page.evaluate("() => { window.__tf.c1.setHeat(0); }")
    time.sleep(0.6)
    return got


def rects(s):
    return s.page.evaluate("() => window.__tf.c1.rects()")


def hover_level(s, name, x, y, skip, level, tag):
    """level: basic | detail. PC: 호버 / Shift+호버, 터치: 탭 / 롱프레스."""
    if MODE == 'touch':
        if level == 'basic':
            s.tap(x, y, 0.0)
        else:
            px, py = s.pt(x, y)
            c = s.cdp()
            c.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': px, 'y': py}]})
            time.sleep(0.6)
            c.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
    else:
        if level == 'basic':
            s.move(x, y, 0.0)
        else:
            s.shift_move(x, y, 0.0)
    t0 = time.time()
    timeline(s, f'{name}/{level}', skip, t0=t0, shot=f'{TAG}_{tag}_{level}')
    if MODE != 'touch' and level == 'detail':
        s.shift_up()
    if MODE == 'touch':
        s.tap(320, 20, 0.3)  # 빈 곳 탭으로 닫기
    else:
        s.move(320, 8, 0.3)


def table_scenarios(s, n):
    got = open_battle(s, n)
    print(f'-- 판 위 코인 {got}장(요청 {n})', flush=True)
    r = rects(s)
    idxs = sorted({0, len(r['table']) // 2, len(r['table']) - 1}) if r['table'] else []
    for i in idxs:
        t = r['table'][i]
        for level in ('basic', 'detail'):
            hover_level(s, f'table{got}_{i}({t["face"]})', t['x'] + 16, t['y'] + 16, ('table', i), level, f'table{got}_{i}')
    return got


def hand_scenarios(s):
    r = rects(s)
    for i in sorted({0, len(r['hand']) // 2, len(r['hand']) - 1}):
        h = r['hand'][i]
        for level in ('basic', 'detail'):
            hover_level(s, f'hand{len(r["hand"])}_{i}', h['cx'], h['cy'], ('hand', i), level, f'hand_{i}')


def settle_scenario(s):
    """정산 중: 정산 버튼을 누른 직후 판 위/손패 코인으로 포인터를 옮긴다."""
    r = rects(s)
    c = r['cashout']
    s.click(c['cx'], c['cy'], 0.0)
    if r['hand']:
        h = r['hand'][len(r['hand']) // 2]
        t0 = time.time()
        s.move(h['cx'], h['cy'], 0.0)
        timeline(s, 'settle/hand_hover', ('hand', len(r['hand']) // 2), t0=t0, shot=f'{TAG}_settle')
    time.sleep(2.5)


def go(s):
    for n in (1, 3, 5):
        got = table_scenarios(s, n)
        if n == 3:
            hand_scenarios(s)
        if n == 5:
            settle_scenario(s)
    print('FAILS', FAILS)
    sys.exit(1 if FAILS else 0)


session(go, BASE, 'fx34', MODE)
