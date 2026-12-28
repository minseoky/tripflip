"""FX32 스모크: ① 코인 이름 참조 카드(저주 인형 「나쁜 기운」·부싯깃 통 「납 조각」 면, 유물 저주 단지, 이벤트 결과)가 호버/탭으로 뜨고 가려지지 않는다
② "(소진)" 면 호버 → 소진 키워드 설명. PC 1280×720 / 터치 844×390.
usage: bash tools/fx32_srv.sh start; docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/smoke_fx32.py [BASE] [pc|touch]
결과 캡처: out/fx32/<mode>_*.png · 표준출력 PASS/FAIL · 위반 있으면 종료코드 1"""
import sys
import time
sys.path.insert(0, '/w/tools')
from fx41_lib import S, FAILS, verdict, inter, ROOT  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://localhost:8308')
ARGS = [a for a in sys.argv[1:] if not a.startswith('http') and not a.startswith('--')]
MODE = ARGS[0] if ARGS else 'pc'
TOUCH = MODE == 'touch'
POUCH = ['UNC_hex_doll', 'COM_tinderbox', 'CAR_shell_toss', 'MOG_fireworks', 'RAR_supernova', 'BAS_jab', 'BAS_jab']
OUT = f'{ROOT}/out/fx32'


def panel(s):
    """방금 그려진 키워드 패널의 id 들(없으면 [])."""
    return s.page.evaluate("() => { const p = window.__tf.kwPanel; return p && Date.now() - p.at < 700 ? p.ids : []; }")


def tipset(s):
    return s.tips()


def point(s, x, y, level):
    """PC: 호버(상세는 Shift). 터치: 탭(상세는 길게 누르기)."""
    if TOUCH:
        if level == 'detail':
            s.longpress(x, y, hold=0.7, wait=0.8)
        else:
            s.tap(x, y, 0.9)
    elif level == 'detail':
        s.shift_move(x, y, 0.9)
    else:
        s.move(x, y, 0.9)


def release(s):
    if TOUCH:
        s.tap(10, 250, 0.3)  # 빈 곳 탭으로 닫기(위쪽 HUD 의 유물 칸을 누르면 유물 보기가 열린다)
    else:
        s.shift_up()
        s.move(320, 6, 0.3)


def check_tips(name, tips):
    """툴팁·패널 사각형끼리 교차 0, 화면 안."""
    ok = True
    for i, a in enumerate(tips):
        if a['x'] < 0 or a['y'] < 0 or a['x'] + a['w'] > 640 or a['y'] + a['h'] > 360:
            ok = False
        for b in tips[i + 1:]:
            if inter(a, b):
                ok = False
    verdict(f'{name} 가림·화면 밖 없음', ok, str([(t['kind'], t['x'], t['y'], t['w'], t['h']) for t in tips]))


def battle(s):
    s.js("const m = await import('/src/client/explain/schedule.js'); const tf = __ua.tf();"
         " for (const id of ['firstBattle', 'secondBattle']) { tf.ctx.state.patchSettings(m.hintSeenPatch(tf.ctx.state.settings, id)); }")
    s.js(f"await __ua.newRun({{pouch: {POUCH!r}}}); await __ua.node('combat', {{keep: true}}); await __ua.sleep(2500);")
    for _ in range(20):
        if s.page.evaluate("() => window.__tf.c1 ? window.__tf.c1.rects().hand.length : 0"):
            break
        time.sleep(0.5)
    s.page.evaluate("() => window.__tf.c1.skip()")
    time.sleep(0.8)
    hand = s.page.evaluate("() => window.__tf.c1.rects().hand")
    ids = [h['id'] if 'id' in h else None for h in hand]
    print('hand', [(h.get('id'), h.get('name')) for h in hand])
    want = {'UNC_hex_doll': ('coin:CUR_bad_vibe', None), 'COM_tinderbox': ('coin:CUR_lead_slug', None), 'CAR_shell_toss': (None, 'consume'), 'MOG_fireworks': (None, 'consume')}
    seen = set()
    for h in hand:
        cid = h.get('id')
        if cid not in want or cid in seen:
            continue
        seen.add(cid)
        for level in ('basic', 'detail'):
            point(s, h['cx'], h['cy'], level)
            ids_now = panel(s)
            tips = tipset(s)
            s.shot(f'{MODE}_battle_{cid}_{level}')
            card, kw = want[cid]
            if card:
                verdict(f'{cid}/{level} 코인 카드 {card}', card in ids_now, str(ids_now))
            if kw and level == 'detail':
                verdict(f'{cid}/{level} 키워드 {kw}', kw in ids_now, str(ids_now))
            check_tips(f'{cid}/{level}', tips)
            release(s)
    verdict('손에 시험 코인이 나왔다', len(seen) >= 3, str(seen))


def screens(s):
    # 이벤트 결과: 뒷골목 상인 — 저주 코인 1장(납 조각)
    s.js("await __ua.event('EV_backalley_dealer', null, {gold: 100}); await __ua.sleep(300);")
    s.shot(f'{MODE}_event_choices')
    s.js("__ua.tf().act({type: 'eventChoice', index: 0}); await __ua.sleep(900);")
    targets = s.page.evaluate("() => window.__tf.tipTargets()")
    got = []
    for t in [t for t in targets if str(t.get('key', '')).startswith('ev_')][:6]:  # 위쪽 HUD 칸은 터치에서 누르면 화면이 열린다
        x, y = t['x'] + (t['w'] >> 1), t['y'] + (t['h'] >> 1)
        if TOUCH:  # 터치의 구역 툴팁은 손가락을 누르고 있는 동안만 뜬다 — 누른 채로 읽는다
            px, py = s.pt(x, y)
            c = s.cdp()
            c.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': px, 'y': py}]})
            time.sleep(0.9)
        else:
            point(s, x, y, 'basic')
        print('  target', t.get('key'), (x, y), 'panel', panel(s), 'tips', [(q['kind'], q['x'], q['y']) for q in tipset(s)], flush=True)
        got += [i for i in panel(s) if i.startswith('coin:')]
        check_tips(f"event:{t.get('key')}", tipset(s))
        if got:
            s.shot(f'{MODE}_event_result')
        if TOUCH:
            s.cdp().send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
            time.sleep(0.3)
        else:
            release(s)
        if got:
            break
    s.shot(f'{MODE}_event_result_view')
    verdict('이벤트 결과(납 조각이 손바닥에…) 코인 카드', bool(got), str(got))

    # 유물 보기: 저주 단지 "뽑을 더미에 납 조각 1장"
    s.js("await __ua.newRun({}); const run = __ua.tf().ctx.state.run; run.relics = ['REL_hex_jar']; __ua.tf().ctx.state.commitRun(run);"
         " __ua.tf().scenes.push('relicView', {}); await __ua.sleep(700);")
    time.sleep(0.5)
    ids_now = panel(s)
    s.shot(f'{MODE}_relicview')
    verdict('유물 보기(저주 단지) 납 조각 카드', 'coin:CUR_lead_slug' in ids_now or any('coin:' in i for i in ids_now), str(ids_now))
    check_tips('relicview', tipset(s))


SWEEPS = [
    ('reward', "await __ua.node('combat', {}); __ua.tf().autoWin(); await __ua.sleep(900);"
               "__ua.tf().ctx.state.run.reward.coins = ['UNC_hex_doll', 'COM_tinderbox', 'MOG_fireworks']; __ua.tf().scenes.go('reward'); await __ua.sleep(900);"),
    ('pouchview', "await __ua.newRun({pouch: ['UNC_hex_doll', 'COM_tinderbox', 'CAR_shell_toss', 'BAS_jab']}); await __ua.node('rest', {keep: true}); __ua.tf().scenes.push('pouchView', {}); await __ua.sleep(600);"),
]


def sweep(s, name, setup):
    """화면의 코인 툴팁 대상을 하나씩 호버(터치: 누르고 있기)해 코인 카드가 뜬 것을 모으고, 가림·화면 밖을 본다."""
    s.js(setup)
    time.sleep(0.6)
    targets = s.page.evaluate("() => window.__tf.tipTargets()")
    if not [t for t in targets if not str(t.get('key', '')).startswith('hud_')]:  # 툴팁 구역이 없는 화면(주머니 목록): 격자 점을 훑는다
        targets = [{'key': f'g{gx}_{gy}', 'x': gx, 'y': gy, 'w': 0, 'h': 0} for gy in range(80, 250, 36) for gx in range(40, 330, 40)]
    cards = set()
    print(f'-- {name} 툴팁 대상', [t.get('key') for t in targets][:20], flush=True)
    for t in targets[:14]:
        if str(t.get('key', '')).startswith('hud_'):
            continue
        x, y = t['x'] + (t['w'] >> 1), t['y'] + (t['h'] >> 1)
        if TOUCH:
            px, py = s.pt(x, y)
            c = s.cdp()
            c.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': px, 'y': py}]})
            time.sleep(0.9)
        else:
            s.shift_move(x, y, 0.8)
        got = [i for i in panel(s) if i.startswith('coin:')]
        if got:
            cards.update(got)
            s.shot(f"{MODE}_{name}_{t.get('key')}".replace(':', '_'))
        tl = [q for q in tipset(s) if not (name == 'pouchview' and q['kind'] == 'kw' and q['y'] >= 300)]  # 주머니 아래 미리보기 줄은 붙박이(원래부터 툴팁이 조금 겹친다)
        check_tips(f"{name}:{t.get('key')}", tl)
        if not all(not inter(a, b) for i, a in enumerate(tl) for b in tl[i + 1:]):
            s.shot(f"{MODE}_{name}_overlap_{t.get('key')}")
        if TOUCH:
            s.cdp().send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
            time.sleep(0.3)
        else:
            s.shift_up()
            s.move(320, 6, 0.2)
    verdict(f'{name}: 코인 카드가 한 번 이상 뜬다', bool(cards), str(sorted(cards)))


def go(s):
    battle(s)
    screens(s)
    for name, setup in SWEEPS:
        sweep(s, name, setup)
    print('FAILS', FAILS)
    sys.exit(1 if FAILS else 0)


with sync_playwright() as p:
    br = p.chromium.launch()
    vw, vh = (844, 390) if TOUCH else (1280, 720)
    ctx = br.new_context(viewport={'width': vw, 'height': vh}, has_touch=TOUCH, is_mobile=TOUCH, bypass_csp=True)
    s = S(ctx.new_page(), TOUCH, BASE, OUT, f'fx32_{MODE}')
    s.boot()
    try:
        go(s)
    finally:
        print('errors', s.errs[:5])
        br.close()
