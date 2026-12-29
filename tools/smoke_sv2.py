"""SV2: 선택 대기(pending) 저장의 브라우저 검증 — 새로고침으로 후보·결과를 바꿀 수 없어야 한다(세이브 스컴 불가).
시나리오: ① 전투 choose 코인 선택창 ② 보상 후보·소비 아이템 ③ 이벤트 선택창·상점·유물 보상 ④ 새로고침 10회 반복 ⑤ 서버 저장→다른 브라우저 컨텍스트 이어하기.
사용: bash tools/fx10_srv.sh start   (8260)
      bash tools/sv2_py.sh tools/smoke_sv2.py [--mode pc|touch] [--base URL] [--reloads 10] [--only 시나리오·server]
결과: out/sv2/smoke_<mode>_*.png · 표준출력 ok/FAIL"""
import json
import os
import sys
import time
import uuid
from playwright.sync_api import sync_playwright

def opt(name, default):
    return sys.argv[sys.argv.index('--' + name) + 1] if '--' + name in sys.argv else default


BASE = opt('base', 'http://127.0.0.1:8260')
MODE = opt('mode', 'pc')
N = int(opt('reloads', '10'))
ROOT = '/w' if os.path.isdir('/w') else os.path.abspath('.')
OUT = f'{ROOT}/out/sv2'
os.makedirs(OUT, exist_ok=True)
PAGE_JS = open(f'{ROOT}/tools/ui_audit_page.js').read()
VIEW = {'viewport': {'width': 1280, 'height': 720}} if MODE == 'pc' else {'viewport': {'width': 844, 'height': 390}, 'has_touch': True, 'is_mobile': True}

# 새로고침 전후로 같아야 하는 모든 것(후보 목록·선택 대기·상점·이벤트·소비 아이템·rng)
SNAP_JS = """() => {
  const tf = window.__tf; const r = tf.ctx.state.run;
  if (!r) return null;
  const j = (x) => JSON.stringify(x === undefined ? null : x);
  return { scene: tf.scene(), screen: r.screen, pending: j(r.pending), bpending: j(r.battle && r.battle.pending), reward: j(r.reward), shop: j(r.shop), event: j(r.event),
    items: j(r.items), relics: j(r.relics), gold: r.gold, hp: r.hp, rng: j(r.rng), pouch: j(r.pouch && r.pouch.cards.map((c) => c.id + c.inst)),
    table: j(r.battle && r.battle.table && r.battle.table.map((c) => c.inst + c.face)), hand: j(r.battle && r.battle.hand && r.battle.hand.map((c) => c.inst)) };
}"""
# 결과 재현: 같은 선택을 순수 엔진에 던져 결과를 직렬화한다(새로고침 전후 동일해야 한다)
CHOOSE_JS = """async () => {
  const R = await import('/src/client/rules.js'); const tf = window.__tf; const run = tf.ctx.state.run;
  const out = [];
  for (let i = 0; i < 3; i++) {
    const r = R.dispatchRun(tf.ctx.content, run, { type: 'battle', action: { type: 'choose', index: i } });
    out.push(JSON.stringify({ t: r.run.battle && r.run.battle.table.map((c) => c.inst + c.face), ev: (r.events || r.battleEvents || []).map((e) => e.t) }));
  }
  return out;
}"""
BATTLE_CHOOSE = ("await __ua.node('combat', {}); const tf = __ua.tf(); const R = await import('/src/client/rules.js'); let run = tf.ctx.state.run; const b = run.battle; "
                 "run = {...run, battle: {...b, hand: b.hand.map((c) => ({...c, id: 'UNC_mirror', up: {H: 1, T: 0}}))}}; "
                 "for (const c of run.battle.hand.map((x) => x.inst)) { const r = R.dispatchRun(tf.ctx.content, run, {type: 'battle', action: {type: 'toss', inst: c}}); if (r.events[0] && r.events[0].t === 'rejected') break; run = r.run; if (run.battle && run.battle.pending) break; } "
                 "tf.ctx.state.commitRun(run); tf.scenes.go('battle'); await __ua.sleep(900);")
WIN = ("for (let i = 0; i < 20 && !__ua.tf().autoWin && !__ua.tf().autoWinV2; i++) await __ua.sleep(200); "
       "if (!__ua.tf().autoWin) __ua.tf().autoWin = __ua.tf().autoWinV2; __ua.tf().autoWin(); await __ua.sleep(900);")
SCENARIOS = [
    ('battle_choose', BATTLE_CHOOSE, 'bpending'),
    ('reward_coins_item', "await __ua.node('combat', {items: ['ITM_trip_candy', null, null]}); " + WIN, 'reward'),
    ('reward_relic_elite', "await __ua.node('elite', {}); " + WIN, 'reward'),
    ('shop', "await __ua.node('shop', {gold: 300});", 'shop'),
    ('event_gacha', "await __ua.event('EV_gacha_machine', 0, {gold: 200});", 'pending'),
    ('event_forge', "await __ua.event('EV_forge_of_faces', 0, {gold: 200});", 'pending'),
    ('event_coin_well', "await __ua.event('EV_coin_well', 0, {gold: 200});", 'pending'),
    ('event_mirror', "await __ua.event('EV_mirror_booth', 0, {gold: 200});", 'pending'),
    ('event_pawn', "await __ua.event('EV_pawn_shop', 1, {gold: 200});", 'pending'),
]
fails = 0


def check(ok, msg):
    global fails
    print(('  ok  ' if ok else 'FAIL  ') + msg, flush=True)
    if not ok:
        fails += 1


def boot(page, extra=''):
    page.goto(f'{BASE}/?debug=1{extra}')
    page.wait_for_function('() => window.__tfReady === true', timeout=30000)
    time.sleep(0.8)


def settings(page):
    page.evaluate("() => window.__tf.state.patchSettings({ bgm: 0, sfx: 0, tutorialDone: true, tutorialHints: false })")


def resume(page):
    ok = page.evaluate("async () => { const m = await import('/src/client/resume.js'); const t = window.__tf; return m.hasSavedRun(t.ctx) ? m.resumeRun(t.ctx) : 'nosave'; }")
    time.sleep(1.2)
    return ok


def reload_resume(page):
    page.reload()
    page.wait_for_function('() => window.__tfReady === true', timeout=30000)
    time.sleep(1.5)
    return resume(page)


def diff(a, b):
    return [k for k in a if a[k] != b.get(k)]


def run_scenario(br, name, js, kind):
    ctx = br.new_context(bypass_csp=True, **VIEW)
    page = ctx.new_page()
    errs = []
    page.on('pageerror', lambda e: errs.append(str(e)))
    boot(page)
    settings(page)
    time.sleep(2)
    page.evaluate(PAGE_JS)
    page.evaluate('() => { window.__ua.rules = 2; }')
    try:
        page.evaluate(f"async () => {{ {js} }}")
    except Exception as e:  # noqa: BLE001
        check(False, f'{name}: 상태 만들기 실패 {str(e)[:120]}')
        ctx.close()
        return
    time.sleep(1.0)
    s0 = page.evaluate(SNAP_JS)
    if s0 is None or (kind == 'bpending' and s0['bpending'] == 'null') or (kind == 'pending' and s0['pending'] == 'null'):
        check(False, f'{name}: 선택 대기가 열리지 않았다(상태 빌더) {s0 and (s0["screen"], s0["pending"][:40], s0["bpending"][:40])}')
        ctx.close()
        return
    if kind == 'reward' and name == 'reward_relic_elite':
        if '"relics":[]' in s0['reward']:
            print(f'  skip {name}: 이번 시드 보상에 유물 후보 없음')
    expected = page.evaluate(CHOOSE_JS) if kind == 'bpending' else None
    page.screenshot(path=f'{OUT}/smoke_{MODE}_{name}_0.png')
    time.sleep(2.5)  # 세이브 디바운스
    bad = []
    for i in range(1, N + 1):
        ok = reload_resume(page)
        s = page.evaluate(SNAP_JS)
        d = diff(s0, s) if s else ['run 없음']
        if ok is not True or d:
            bad.append((i, ok, d))
            break
        if kind == 'bpending' and page.evaluate(CHOOSE_JS) != expected:
            bad.append((i, ok, ['선택 결과']))
            break
    check(not bad, f'{name}: 새로고침 {N}회 후보·결과·rng·아이템 동일' + (f' — 실패 {bad[0]}' if bad else ''))
    page.screenshot(path=f'{OUT}/smoke_{MODE}_{name}_{N}.png')
    check(not errs, f'{name}: 페이지 오류 없음 {errs[:2]}')
    ctx.close()


def server_scenario(br):
    """⑤ 계정 저장 → 쿠키만 가진 새 컨텍스트(빈 localStorage)에서 이어하기."""
    nick = 'sv2' + uuid.uuid4().hex[:6]
    ctxA = br.new_context(bypass_csp=True, **VIEW)
    a = ctxA.new_page()
    boot(a)
    res = a.evaluate("async (n) => { const r = await fetch('/api/auth/register', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({nick: n, password: 'sv2-test-pass-1', ageConfirmed: true})}); return {s: r.status, b: (await r.text()).slice(0, 120)}; }", nick)
    if res['s'] not in (200, 201):
        check(False, f'계정 만들기 실패 {res}')
        ctxA.close()
        return
    a.evaluate("() => localStorage.setItem('tf.account', '1')")
    boot(a)
    settings(a)
    a.evaluate(PAGE_JS)
    a.evaluate('() => { window.__ua.rules = 2; }')
    check(a.evaluate("() => !window.__tf.ctx.state.guest"), '⑤ 계정으로 로그인한 상태(게스트 아님)')
    a.evaluate(f"async () => {{ {BATTLE_CHOOSE} }}")
    time.sleep(0.5)
    s0 = a.evaluate(SNAP_JS)
    expected = a.evaluate(CHOOSE_JS)
    check(s0['bpending'] != 'null', '⑤ 계정 런에서 전투 선택 대기가 열렸다')
    a.evaluate("async () => { await window.__tf.ctx.saveSync.flush(); }")
    time.sleep(2)
    info = a.evaluate("async () => { const r = await fetch('/api/save'); const j = await r.json().catch(() => null); const sv = j && (j.save || j); return {st: window.__tf.ctx.saveSync.status(), http: r.status, hasRun: !!(sv && sv.run), keys: sv ? Object.keys(sv).slice(0, 12) : null, err: j && j.error}; }")
    check(info['hasRun'], f'⑤ 서버에 런이 저장됐다 {info}')
    cookies = ctxA.cookies()
    ctxB = br.new_context(bypass_csp=True, **VIEW)
    ctxB.add_cookies(cookies)
    ctxB.add_init_script("localStorage.getItem('tf.account') || localStorage.setItem('tf.account', '1')")
    b = ctxB.new_page()
    boot(b)
    check(b.evaluate("() => !window.__tf.ctx.state.guest"), '⑤ 다른 컨텍스트도 로그인 상태')
    ok = resume(b)
    s1 = b.evaluate(SNAP_JS)
    d = diff(s0, s1) if s1 else ['run 없음']
    check(ok is True and not d, f'⑤ 서버 저장 → 다른 컨텍스트 이어하기 동일 ok={ok} diff={d}')
    check(b.evaluate(CHOOSE_JS) == expected, '⑤ 다른 컨텍스트에서 같은 선택 결과')
    b.screenshot(path=f'{OUT}/smoke_{MODE}_server_B.png')
    ctxA.close()
    ctxB.close()


with sync_playwright() as pw:
    br = pw.chromium.launch()
    only = opt('only', None)
    for name, js, kind in SCENARIOS:
        if only and only not in name:
            continue
        print(f'== {name} ({MODE})', flush=True)
        run_scenario(br, name, js, kind)
    if not only or only == 'server':
        print(f'== server ({MODE})', flush=True)
        server_scenario(br)
    br.close()
print('FAILS:', fails)
sys.exit(1 if fails else 0)
