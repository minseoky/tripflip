"""FX34 스모크: 코인 툴팁과 지연 등장 키워드 패널이 서로·핵심 정보를 가리지 않는다(시간 경과 0.2/1/2.5/4초).
전투: 판 위 코인 1·3·5장 × 앞/뒤 × (왼/가운데/오른쪽 코인) × (강화·저주·키워드 면이 섞인 주머니) × 기본/상세 × 손패·판·정산 중, PC 1280×720 / 터치 844×390.
usage: bash tools/fx34_srv.sh start; docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/smoke_fx34.py [BASE] [pc|touch] [--tag before|after]
결과 캡처: out/fx34/<tag>_*.png · 표준출력 PASS/FAIL · 위반 있으면 종료코드 1"""
import sys
import time
sys.path.insert(0, '/w/tools')
import fx34_lib as L
from fx34_lib import session, FAILS, timeline, open_battle

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://localhost:8310')
ARGS = [a for a in sys.argv[1:] if not a.startswith('http') and not a.startswith('--')]
MODE = ARGS[0] if ARGS else 'pc'
TAG = sys.argv[sys.argv.index('--tag') + 1] if '--tag' in sys.argv else 'after'

def rects(s):
    return s.page.evaluate("() => window.__tf.c1.rects()")


def hover_level(s, name, x, y, skip, level, tag, secs=L.SECS, need=True):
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
    timeline(s, f'{name}/{level}', skip, secs=secs, t0=t0, shot=f'{TAG}_{tag}_{level}', want=need, always=need)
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


SCREENS = [
    ('reward', "await __ua.node('combat', {}); __ua.tf().autoWin(); await __ua.sleep(900);"
               "__ua.tf().ctx.state.run.reward.coins = ['BAS_jab', 'UNC_venom_pin', 'UNC_triple_threat']; __ua.tf().scenes.go('reward'); await __ua.sleep(900);"),
    ('shop', "await __ua.node('shop', {gold: 400});"),
    ('pouchview', "await __ua.node('rest', {}); __ua.tf().scenes.push('pouchView', {}); await __ua.sleep(500);"),
    ('codex', "__ua.tf().scenes.go('codex'); await __ua.sleep(700);"),
    ('species', "__ua.tf().scenes.go('speciesSelect'); await __ua.sleep(700);"),
    ('event_forge', "await __ua.event('EV_forge_of_faces', 0, {gold: 200}); await __ua.sleep(300);"),
    ('rest_upgrade', "await __ua.node('rest', {}); __ua.tf().act({type: 'restChoice', option: 'upgrade'}); await __ua.sleep(700);"),
    ('coindetail', "await __ua.node('rest', {}); const c = __ua.tf().ctx.state.run.pouch.cards[0]; __ua.tf().scenes.push('coinDetail', {card: c}); await __ua.sleep(500);"),
    ('battle_pile', "await __ua.node('combat', {}); __ua.tf().scenes.push('pouchView', {tab: 'draw'}); await __ua.sleep(500);"),
]


def screen_sweep(s, name, setup, limit=12):
    """화면의 모든 툴팁 대상(균등 표집 limit 개)에 호버(+Shift/롱프레스)해 0.3·2.5초에 툴팁끼리·버튼 교차를 본다."""
    s.js(setup)
    time.sleep(0.6)
    targets = s.page.evaluate("() => window.__tf.tipTargets()")
    step = max(1, len(targets) // limit)
    for t in targets[::step][:limit]:
        x, y = t['x'] + (t['w'] >> 1), t['y'] + (t['h'] >> 1)
        for level in ('basic', 'detail'):
            hover_level(s, f'{name}:{t["key"]}', x, y, None, level, f'{name}_{t["key"]}'.replace(':', '_'), secs=(0.3, 2.5), need=False)


def go(s):
    if '--screens' in sys.argv:
        for name, setup in SCREENS:
            screen_sweep(s, name, setup)
        print('FAILS', FAILS)
        sys.exit(1 if FAILS else 0)
    for n in (1, 3, 5):
        got = table_scenarios(s, n)
        if n == 3:
            hand_scenarios(s)
        if n == 5:
            settle_scenario(s)
    n = len(L.LUMPS)
    print('LUMP 덩어리', n, '개 중 compact', sum(1 for _, l in L.LUMPS if l['compact']), '· 키워드 줄임', sum(1 for _, l in L.LUMPS if l['kwN'] < l['kwAll']), '· 모드', sorted({l.get('mode', '?') for _, l in L.LUMPS}), [l.get('mode') for _, l in L.LUMPS])
    print('FAILS', FAILS)
    sys.exit(1 if FAILS else 0)


session(go, BASE, 'fx34', MODE)
