"""툴팁 감사(FX12): 화면 상태마다 모든 호버/길게 누르기 대상에 포인터를 올려 보고, 그려진 툴팁·키워드 패널·고정 패널 사각형이
활성 조작 버튼(위젯 사각형 · 금지 영역 등록분 · 전투 고정 버튼)이나 해설 카드와 교차하면 위반으로 보고한다.
사용: bash tools/fx12_srv.sh start
      docker run --rm --network host -v /home/agent/work/tripflip:/w -w /w lunch-pw:1 python3 tools/tooltip_audit.py [BASE] [--quick] [--only 부분문자열] [--res WxH,...] [--grid]
대상: tipRegion 영역 · 위젯 · 전투 손패/테이블/소모품/유물/적 · 주머니 격자 칸 · (--grid 또는 지정 상태) 48px 격자 훑기.
결과: out/fx12/tooltip_audit.json · 표준출력(위반 0 이어야 통과). 위반 시 out/fx12/tip_<상태>_<해상도>.png."""
import json
import os
import sys
import time
from playwright.sync_api import sync_playwright

FLAGS = set(a for a in sys.argv[1:] if a.startswith('--'))
BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://localhost:8262')
V1 = '--v1' in FLAGS  # 예전 규칙 회귀(?rules=1 + v1 상태·이벤트). 기본은 v2(URL 에 규칙 인자 없음 = 실제 기본 경로)
QS = 'debug=1' + ('&rules=1' if V1 else '') + ('&noavoid=1' if '--noavoid' in FLAGS else '')  # --noavoid: 금지 영역 회피를 끈 "수정 전" 기준선
ROOT = '/w' if os.path.isdir('/w') else os.path.abspath('.')
OUT = f'{ROOT}/out/fx12'
os.makedirs(OUT, exist_ok=True)
ONLY = sys.argv[sys.argv.index('--only') + 1] if '--only' in sys.argv else None
RES_ARG = sys.argv[sys.argv.index('--res') + 1] if '--res' in sys.argv else None
RESOLUTIONS = [(1280, 720, False), (1366, 768, False), (844, 390, True), (667, 375, True)]
if RES_ARG:
    RESOLUTIONS = [(int(r.split('x')[0]), int(r.split('x')[1]), int(r.split('x')[0]) < 900) for r in RES_ARG.split(',')]
GRID_STATES = ('reward', 'shop', 'rest', 'map1', 'hub', 'species', 'codex')
# 허용 목록: (상태 부분문자열, 위젯 라벨 부분문자열, 사유) — 툴팁이 그 버튼을 가려도 되는 경우(현재 없음)
ALLOW = []
CW, CH = 640, 360


def inter(a, b):
    w = min(a['x'] + a['w'], b['x'] + b['w']) - max(a['x'], b['x'])
    h = min(a['y'] + a['h'], b['y'] + b['h']) - max(a['y'], b['y'])
    return w > 0 and h > 0


PROBE_JS = """() => {
  const tf = window.__tf; const now = Date.now();
  const ws = tf.widgets().filter((w) => !w.noPointer && ['button', 'toggle', 'slider', 'tabs'].includes(w.type)).map((w) => ({ x: w.x, y: w.y, w: w.w, h: w.h, label: w.type + ':' + (w.label || '-') }));
  const cur = tf.scenes.current();
  let fixed = [];
  if (cur && cur.id === 'battle' && tf.c1) {
    const r = tf.c1.rects();
    const box = (c, w, h) => ({ x: c.cx - (w >> 1), y: c.cy - (h >> 1), w, h });
    fixed = [{ ...box(r.throw, 80, 28), label: 'throw' }, { ...box(r.cashout, 80, 28), label: 'cashout' }, { ...box(r.menu, 32, 22), label: 'menu' }];
  } else if (cur && cur.id === 'battle' && tf.k2) {
    const r = tf.k2.rects();
    const box = (c, w, h) => ({ x: c.cx - (w >> 1), y: c.cy - (h >> 1), w, h });
    fixed = [{ ...box(r.cashout, 72, 28), label: 'cashout' }, { ...box(r.callH, 32, 20), label: 'callH' }, { ...box(r.callT, 32, 20), label: 'callT' }, { ...box(r.menu, 32, 22), label: 'menu' }];
  }
  const card = tf.explain && tf.explain.card ? tf.explain.card() : null;
  const cardRects = card ? [{ ...card.panel, label: 'explainCard' }, ...((card.buttons && Array.isArray(card.buttons)) ? card.buttons.map((b) => ({ ...b, label: 'cardBtn' })) : [])] : [];
  return { scene: tf.scene(), tips: (tf.tipDrawn || []).filter((t) => now - t.at < 250), widgets: ws, fixed, cardRects, avoid: tf.avoidRects() };
}"""

TARGETS_JS = """() => {
  const tf = window.__tf; const cur = tf.scenes.current(); const out = [];
  for (const t of tf.tipTargets()) out.push({ n: 'tip:' + t.key, x: t.x + (t.w >> 1), y: t.y + (t.h >> 1) });
  for (const w of tf.widgets()) if (w.type !== 'list' && !w.noPointer) out.push({ n: 'w:' + w.label, x: w.x + (w.w >> 1), y: w.y + (w.h >> 1) });
  if (cur && cur.scene && cur.scene.debugCells) for (const c of cur.scene.debugCells()) out.push({ n: 'cell:' + c.id, x: c.x, y: c.y });
  if (cur && cur.id === 'battle' && (tf.c1 || tf.k2)) {
    const r = (tf.c1 || tf.k2).rects();
    for (const k of ['hand', 'table', 'items', 'relics', 'enemies']) (r[k] || []).forEach((e, i) => out.push({ n: k + i, x: e.cx, y: e.cy }));
    if (tf.c1) { out.push({ n: 'gauge', x: r.gauge.x + 20, y: r.gauge.y + 40 }, { n: 'throw', x: r.throw.cx, y: r.throw.cy }, { n: 'cashout', x: r.cashout.cx, y: r.cashout.cy }); }
  }
  return out;
}"""


def check(probe, sid):
    bad = []
    btns = probe['widgets'] + probe['fixed'] + probe['cardRects']
    for t in probe['tips']:
        for b in btns:
            if inter(t, b) and not any(a[0] in sid and a[1] in b['label'] for a in ALLOW):
                bad.append((t['kind'], f"툴팁 {t['kind']}({t['x']},{t['y']},{t['w']}x{t['h']}) ↔ {b['label']}({b['x']},{b['y']},{b['w']}x{b['h']})"))
        for b in probe['avoid']:
            if inter(t, b):
                bad.append((t['kind'], f"툴팁 {t['kind']}({t['x']},{t['y']},{t['w']}x{t['h']}) ↔ 금지영역({b['x']},{b['y']},{b['w']}x{b['h']})"))
    return bad


def main():
    states = json.load(open(f"{ROOT}/tools/ui_audit_states{'' if V1 else '_v2'}.json"))['states']
    ev = json.load(open(f"{ROOT}/data/{'' if V1 else 'v2/'}events.json"))
    evs = ev['events'] if isinstance(ev, dict) else ev
    for e in evs:
        if e['id'] in ('EV_forge_of_faces',) or '--events' in FLAGS:
            opts = "{gold: 200, relics: ['REL_lucky_antenna']}" if V1 else '{gold: 200}'
            states.append({'id': f"event_{e['id']}_c0", 'js': f"await __ua.event('{e['id']}', 0, {opts});", 'pick': True})
    if V1: states.append({'id': 'rest_merge', 'js': "await __ua.node('rest', {pouch: ['GLM_fortune_dart','GLM_fortune_dart','GLM_oracle_eye','GLM_oracle_eye','GLM_wish_bell','GLM_wish_bell','GLM_fortune_dart','GLM_oracle_eye','GLM_wish_bell','GLM_fortune_dart','GLM_oracle_eye','GLM_wish_bell']}); __ua.tf().act({type: 'restChoice', option: 'merge'}); await __ua.sleep(700);", 'pick': True})
    if ONLY:
        states = [s for s in states if ONLY in s['id']]
    if '--quick' in FLAGS:
        keep = ('hub', 'species', 'map1', 'battle', 'battle_v2', 'shop', 'rest', 'reward', 'pouchview', 'codex', 'event_EV_forge', 'rest_merge', 'battle_trayopen')
        states = [s for s in states if s['id'] in keep or s['id'].startswith('event_EV_forge')]
    page_js = open(f'{ROOT}/tools/ui_audit_page.js').read()
    report = []
    with sync_playwright() as p:
        br = p.chromium.launch()
        for (W, H, touch) in RESOLUTIONS:
            ctxb = br.new_context(viewport={'width': W, 'height': H}, has_touch=touch, is_mobile=touch, bypass_csp=True)
            page = ctxb.new_page()
            errs = []
            page.on('pageerror', lambda e: errs.append(str(e)))
            page.goto(f'{BASE}/?{QS}')
            page.wait_for_function('() => window.__tfReady === true', timeout=30000)
            time.sleep(0.8)
            page.evaluate("() => window.__tf.state.patchSettings({ bgm: 0, sfx: 0, tutorialDone: true, tutorialHints: false })")
            page.evaluate("() => window.__tf.scenes.go('login')")
            time.sleep(0.4)
            try:
                page.click('text=게스트로 시작', timeout=3000)
            except Exception:
                pass
            time.sleep(3)
            page.evaluate(page_js)
            page.evaluate('(v) => { window.__ua.rules = v; }', 1 if V1 else 2)
            primary = (W, H) in ((1280, 720), (844, 390))
            for st in states:
                if not primary and st['id'] not in ('hub', 'map1', 'battle', 'battle_v2', 'shop', 'rest', 'reward', 'rest_merge') and not st['id'].startswith('event_EV_forge'):
                    continue
                try:
                    def setup():
                        page.evaluate(f"async () => {{ {st['js']} }}")
                        time.sleep(0.7)
                        if st.get('pick'):
                            page.evaluate("""async () => { const tf = window.__tf; const cur = tf.scenes.current(); if (!cur || cur.id !== 'pouchView') return;
                              const cells = cur.scene.debugCells().filter((c) => c.cand);
                              const tap = (c) => { for (const t of ['pointermove', 'pointerdown', 'pointerup']) tf.scenes.dispatchInput({ type: t, x: c.x, y: c.y, button: 0, pointerType: 'mouse' }); };
                              if (cells.length) tap(cells[cells.length - 1]);
                              await window.__ua.sleep(250); }""")
                            time.sleep(0.3)
                    setup()
                    base = page.evaluate("() => window.__tf.scene()")
                    targets = page.evaluate(TARGETS_JS)
                    if '--grid' in FLAGS or any(st['id'].startswith(g) for g in GRID_STATES):
                        step = 48 if primary else 80
                        targets += [{'n': f'g{x},{y}', 'x': x, 'y': y} for y in range(16, CH, step) for x in range(16, CW, step)]
                    bad = []
                    seen = set()
                    n = 0
                    # 호버 없이 떠 있는 고정 패널(키워드 패널 at 등)
                    time.sleep(0.3)
                    pr = page.evaluate(PROBE_JS)
                    for k, m in check(pr, st['id']):
                        bad.append(('고정', m))
                    for t in targets:
                        n += 1
                        x, y = t['x'], t['y']
                        if touch:
                            page.evaluate("([x, y]) => { const tf = window.__tf; tf.scenes.dispatchInput({ type: 'pointermove', x, y, pointerType: 'touch' }); tf.scenes.dispatchInput({ type: 'pointerdown', x, y, button: 0, pointerType: 'touch' }); }", [x, y])
                            time.sleep(0.5)
                        else:
                            page.evaluate("([x, y]) => window.__tf.scenes.dispatchInput({ type: 'pointermove', x, y, pointerType: 'mouse' })", [x, y])
                            time.sleep(0.2)
                        pr = page.evaluate(PROBE_JS)
                        if touch:
                            page.evaluate("([x, y]) => { const tf = window.__tf; tf.scenes.dispatchInput({ type: 'pointermove', x: x + 30, y: y + 30, pointerType: 'touch' }); tf.scenes.dispatchInput({ type: 'pointerup', x: x + 400, y: y + 400, button: 0, pointerType: 'touch', dragged: true, afterLongPress: true }); }", [x, y])
                        for k, m in check(pr, st['id']):
                            key = (t['n'], m)
                            if key not in seen:
                                seen.add(key)
                                bad.append((t['n'], m))
                                if len(bad) == 1:
                                    page.screenshot(path=f"{OUT}/tip_{st['id']}_{W}x{H}.png")
                        if pr['scene'] != base:
                            setup()
                            base = page.evaluate("() => window.__tf.scene()")
                    report.append({'res': f'{W}x{H}', 'state': st['id'], 'targets': n, 'violations': bad})
                    print(('FAIL ' if bad else 'ok   ') + f"{W}x{H} {st['id']} targets={n}" + ''.join(f'\n       [{a}] {m}' for a, m in bad[:12]), flush=True)
                except Exception as e:  # noqa: BLE001
                    report.append({'res': f'{W}x{H}', 'state': st['id'], 'error': str(e)[:300]})
                    print(f"ERR  {W}x{H} {st['id']}: {str(e)[:200]}", flush=True)
            if errs:
                report.append({'res': f'{W}x{H}', 'state': '_console', 'errors': errs[:20]})
            ctxb.close()
        br.close()
    json.dump(report, open(f'{OUT}/tooltip_audit.json', 'w'), ensure_ascii=False, indent=1)
    nviol = sum(len(r.get('violations', [])) for r in report)
    nerr = len([r for r in report if r.get('error')])
    print(f'\n검사 {len([r for r in report if "violations" in r])}건, 위반 {nviol}건, 오류 {nerr}건')
    sys.exit(1 if nviol or nerr else 0)


def fx41():
    """FX41: 코인 툴팁 2단 시나리오(보상 선택창 독침 핀 left/mid/right × 기본/상세 × PC·터치, 시간 경과 0.2/1/2.5/4/8초).
    usage: ... tooltip_audit.py [BASE] --fx41   → 위반 0 이어야 통과."""
    sys.path.insert(0, f'{ROOT}/tools')
    import fx41_lib as L
    for mode in ('pc', 'touch'):
        def run(sess, mode=mode):
            L.reward_audit(sess, mode)
            if mode == 'pc':
                L.reward_setup(sess, 2)
                c = L.cells(sess)[2]
                L.still_audit(sess, 'reward_coin_pick_venom_pin_right', c['x'], c['y'])
                sess.js("await __ua.node('combat', {}); await __ua.sleep(3500);")
                h = sess.page.evaluate("() => window.__tf.c1.rects().hand[1]")
                L.still_audit(sess, 'battle_hand_coin', h['cx'], h['cy'])
        L.session(run, BASE, 'audit', mode)
    print(f'\nFX41 시나리오 위반 {len(L.FAILS)}건', L.FAILS)
    sys.exit(1 if L.FAILS else 0)


def fx34():
    """FX34: 시간 경과 시나리오(호버 후 0.2/1/2.5/4초에 모든 툴팁·패널 rect 수집 → 서로·버튼·핵심 정보와 교차하면 실패).
    전투: 판 위 코인 1·3·5장 × 앞/뒤 × (왼/가운데/오른쪽 코인) × 강화·저주·키워드 면 × 기본/상세 × 손패·판·정산 중, PC 1280×720 · 터치 844×390.
    화면: 보상·상점·주머니·도감·종족 선택·이벤트·코인 상세 전 툴팁 대상. + 보상 독침 핀 left/mid/right(--fx41 시나리오).
    usage: ... tooltip_audit.py [BASE] --fx34   → 위반 0 이어야 통과(smoke_fx34.py 를 모드별로 돌린다)."""
    import subprocess
    rc = 0
    for args in (['pc'], ['touch'], ['pc', '--screens'], ['touch', '--screens']):
        r = subprocess.run([sys.executable, f'{ROOT}/tools/smoke_fx34.py', BASE, *args, '--tag', 'audit'], capture_output=True, text=True)
        tail = [ln for ln in r.stdout.splitlines() if ln.startswith(('FAIL', 'LUMP', 'FAILS'))]
        print(f'fx34 {" ".join(args)}: rc={r.returncode}', *tail[:12], sep='\n  ' if tail else '')
        rc |= r.returncode
    r = subprocess.run([sys.executable, f'{ROOT}/tools/tooltip_audit.py', BASE, '--fx41'], capture_output=True, text=True)
    print('fx41 reward 시나리오 rc=', r.returncode, r.stdout.strip().splitlines()[-1] if r.stdout.strip() else '')
    sys.exit(rc | r.returncode)


if '--fx34' in FLAGS:
    fx34()
if '--fx41' in FLAGS:
    fx41()
main()
