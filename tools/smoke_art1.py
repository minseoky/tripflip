"""ART1 스모크: 알파벳 박스(에셋 폴백) 제거 확인 — 느린 네트워크에서 첫 접속 → 타이틀·허브·종족 선택 → 상점 유물(신규 아이콘) → 뒷골목 딜러 이벤트
+ 로드 지연/실패 중 폴백 실루엣과 로딩 완료 후 자동 갱신. 캡처: out/art1/<vp>_*.png (Read 로 확인).
사용: docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/smoke_art1.py BASE=http://localhost:8304 [VP=pc|port]"""
import json
import os
import sys
import time

from playwright.sync_api import sync_playwright

args = dict(a.split('=', 1) for a in sys.argv[1:] if '=' in a)
BASE = args.get('BASE', 'http://localhost:8304')
VP = args.get('VP', 'pc')
ROOT = '/w' if os.path.isdir('/w') else os.path.abspath('.')
OUT = f'{ROOT}/out/art1'
os.makedirs(OUT, exist_ok=True)
UA_JS = open(f'{ROOT}/tools/ui_audit_page.js').read()
SIZES = {'pc': (1280, 720, False), 'land': (844, 390, True), 'port': (390, 844, True)}  # port 는 회전 안내 오버레이가 덮어 허브 진입 검사가 실패한다
checks = []


def check(name, ok, extra=''):
    checks.append((name, bool(ok)))
    print(('PASS ' if ok else 'FAIL ') + name + (f'  {extra}' if extra else ''), flush=True)


ARTS = ['curse_furnace', 'tithe_box', 'curse_whetstone', 'grudge_ledger', 'lead_lining', 'curse_bond', 'debt_octopus', 'moon_debt', 'coal_tongs', 'echo_mold', 'dealer_card', 'black_envelope', 'hexed_compass', 'pawn_ticket']
_rel = json.load(open(f'{ROOT}/data/v2/relics.json', encoding='utf-8'))['relics']
NEW_RELICS = [r['id'] for r in _rel if r['art'].replace('relic_', '') in ARTS]

with sync_playwright() as p:
    w, h, mobile = SIZES[VP]
    br = p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required'])
    cx = br.new_context(viewport={'width': w, 'height': h}, bypass_csp=True, is_mobile=mobile, has_touch=mobile, device_scale_factor=1)
    page = cx.new_page()
    errs = []
    notfound = []
    page.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    page.on('pageerror', lambda e: errs.append(str(e)))
    page.on('response', lambda r: notfound.append(r.url) if r.status == 404 else None)
    cdp = cx.new_cdp_session(page)
    cdp.send('Network.enable')
    cdp.send('Network.setCacheDisabled', {'cacheDisabled': True})
    cdp.send('Network.emulateNetworkConditions', {'offline': False, 'latency': 80, 'downloadThroughput': 600_000, 'uploadThroughput': 300_000})

    def shot(n):
        page.screenshot(path=f'{OUT}/{VP}_{n}.png')

    def st(ids):
        return page.evaluate("(ids) => ids.map((i) => window.__tf.ctx.assets.status(i))", ids)

    page.route('**/assets/events/event_pawn_shop.png', lambda route: route.abort())  # 이 한 장만 계속 실패시킨다(폴백→복구 확인)
    page.goto(f'{BASE}/?debug=1', wait_until='commit')
    page.wait_for_function('() => window.__tfReady === true', timeout=120000)
    time.sleep(0.4)
    s0 = st(['species_glim', 'species_zizi'])
    check('타이틀 첫 프레임에 종족 스프라이트가 실물(폴백 아님)', s0 == ['loaded', 'loaded'], str(s0))
    shot('title_first')
    page.evaluate("() => window.__tf.state.patchSettings({ bgm: 0, sfx: 0, tutorialDone: true, tutorialHints: false })")
    page.evaluate(UA_JS)
    page.evaluate('() => { window.__ua.rules = 2; }')  # Rules v2 콘텐츠(저주 유물은 v2 에만 있다)
    # 게스트로 허브
    page.evaluate("() => window.__tf.click('시작하기')")
    time.sleep(0.5)
    try:
        page.click('text=게스트로 시작', timeout=3000)
    except Exception:
        pass
    for _ in range(40):
        if page.evaluate('() => window.__tf.scene()') == 'hub':
            break
        time.sleep(0.2)
    time.sleep(0.6)
    check('허브 진입', page.evaluate('() => window.__tf.scene()') == 'hub')
    shot('hub')
    page.evaluate("() => window.__tf.click('새 런')")
    time.sleep(1.0)
    check('종족 선택 진입', page.evaluate('() => window.__tf.scene()') == 'speciesSelect')
    sp = ['species_glim', 'species_moog', 'species_carapace', 'species_zizi', 'species_null', 'species_echo']
    check('종족 6종 스프라이트 실물', st(sp) == ['loaded'] * 6, str(st(sp)))
    shot('species')

    # 상점: 신규 유물(저주 계열)을 진열에 심어 아이콘 확인 + 소지 유물 HUD
    r = page.evaluate("async () => { const r = await window.__ua.node('shop', { gold: 999, relics: %s }); return r; }" % json.dumps(NEW_RELICS))
    check('상점 진입', r.get('ok'), str(r))
    time.sleep(1.2)
    page.evaluate("async () => { const ids = window.__tf.ctx.manifest.assets.filter((a) => a.kind === 'relic').map((a) => a.id); await window.__tf.ctx.assets.load((a) => ids.includes(a.id), { priority: 9 }); }")
    time.sleep(0.8)
    shot('shop_relics')
    rl = page.evaluate("() => window.__tf.ctx.manifest.assets.filter((a) => a.kind === 'relic').map((a) => [a.id, window.__tf.ctx.assets.status(a.id)])")
    bad = [i for i, s in rl if s != 'loaded']
    check('유물 아이콘 전부 실물', not bad, ','.join(bad[:6]))

    # 도감 유물 탭(전 유물 한 화면)
    page.evaluate("() => window.__tf.scenes.go('codex')")
    time.sleep(1.0)
    page.evaluate("() => window.__ua.tab(1)")
    time.sleep(0.6)
    shot('codex_relics')

    # 이벤트: 뒷골목 딜러
    ev = page.evaluate("async () => { return await window.__ua.event('EV_backalley_dealer', null, { gold: 200 }); }")
    time.sleep(1.0)
    check('뒷골목 딜러 이벤트 진입', page.evaluate('() => window.__tf.scene()') == 'event', str(ev))
    check('이벤트 초상 실물', st(['event_backalley_dealer']) == ['loaded'])
    shot('event_dealer')
    for evid in ['EV_overdue_notice', 'EV_curse_shrine', 'EV_ominous_gift', 'EV_curse_market', 'EV_debt_octopus', 'EV_hex_tattoo']:
        try:
            page.evaluate("async (id) => { return await window.__ua.event(id, null, { gold: 200 }); }", evid)
            time.sleep(0.7)
            shot('event_' + evid[3:])
        except Exception as e:
            check('이벤트 ' + evid, False, str(e)[:80])

    # 실패한 에셋: 폴백 실루엣이 보이고(알파벳 아님), 네트워크가 돌아온 뒤 이벤트에 들어가면 곧바로 실물로 바뀐다
    page.evaluate("() => window.__tf.scenes.go('hub')")
    time.sleep(6.0)  # 백오프 재시도(1.5s, 3s)까지 소진
    check('차단된 요청은 폴백(placeholder)', st(['event_pawn_shop']) == ['placeholder'], str(st(['event_pawn_shop'])))
    page.evaluate("async () => { await window.__ua.event('EV_pawn_shop', null, { gold: 200 }); }")
    time.sleep(0.8)
    shot('event_fallback')
    page.unroute('**/assets/events/event_pawn_shop.png')
    page.evaluate("async () => { await window.__ua.event('EV_pawn_shop', null, { gold: 200 }); }")
    time.sleep(2.5)
    check('네트워크 복구 후 이벤트 진입 → 자동 실물', st(['event_pawn_shop']) == ['loaded'], str(st(['event_pawn_shop'])))
    shot('event_recovered')
    stats = page.evaluate('() => window.__tf.ctx.assets.stats()')
    print('stats', json.dumps(stats))
    br.close()

bad404 = [u for u in notfound if '/assets/' in u]
check('에셋 404 없음', not bad404, ','.join(bad404[:5]))
check('콘솔 오류 없음(진단 전송 제외)', not [e for e in errs if 'diag' not in e and 'ERR_FAILED' not in e], ' | '.join(errs[:3]))
fails = [n for n, ok in checks if not ok]
print(f'결과 {len(checks) - len(fails)}/{len(checks)}', 'FAIL: ' + ', '.join(fails) if fails else 'ALL PASS')
sys.exit(1 if fails else 0)
