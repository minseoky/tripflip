"""UI 감사(FX10): 모든 화면 상태에서 위젯이 캔버스 안에 들어오는지·가려지지 않는지·겹치지 않는지·필수 버튼이 있는지 검사.
사용: bash tools/fx10_srv.sh start
      docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/ui_audit.py [BASE] [--v1] [--quick] [--shots] [--only 부분문자열] [--res WxH,...]
상태 목록(기본 = v2): tools/ui_audit_states_v2.json + data/v2/events.json(이벤트 25종 × 선택지). --v1 = 예전 규칙 회귀(?rules=1): tools/ui_audit_states.json + data/events.json. 결과: out/fx10/audit.json · 표준출력 요약(위반 0 이어야 통과).
캡처: out/fx10/<상태>_<해상도>.png (--shots 또는 위반 시)."""
import json
import os
import sys
import time
from playwright.sync_api import sync_playwright

ARGS = [a for a in sys.argv[1:] if not a.startswith('--')]
FLAGS = set(a for a in sys.argv[1:] if a.startswith('--'))
BASE = ARGS[0] if ARGS else 'http://localhost:8260'
ROOT = '/w' if os.path.isdir('/w') else os.path.abspath('.')
OUT = f'{ROOT}/out/fx10'
os.makedirs(OUT, exist_ok=True)
ONLY = sys.argv[sys.argv.index('--only') + 1] if '--only' in sys.argv else None
RES_ARG = sys.argv[sys.argv.index('--res') + 1] if '--res' in sys.argv else None

RESOLUTIONS = [(1280, 720, False), (1366, 768, False), (1920, 1080, False), (844, 390, True), (740, 360, True), (667, 375, True), (390, 844, True)]
if RES_ARG:
    RESOLUTIONS = [(int(r.split('x')[0]), int(r.split('x')[1]), int(r.split('x')[0]) < 900) for r in RES_ARG.split(',')]
# 가림 허용 목록: (위젯 type 또는 라벨 부분문자열, 사유)
ALLOW_OCCLUDED = [('tabs', '탭 히트 영역은 위아래로 확장됨(주변 위젯과 겹쳐도 글자 영역은 분리)'), ('list', '스크롤 리스트는 배경 영역')]
CW, CH = 640, 360
PICK_VERBS = ('앞면', '뒷면', '선택', '제거', '강화', '합성', '변환', '교환', '리포지')
SAFE_LABELS = ('닫기', '취소', '건너뛰기', '돌아가기', '확인', '계속', '뒤로', '나가기', '새 것을 버리기', '취소하기')


V1 = '--v1' in FLAGS  # 예전 규칙 회귀: ?rules=1 + ui_audit_states.json + data/events.json. 기본은 v2(URL 에 규칙 인자 없음 = 실제 기본 경로)


def load_states():
    if V1:
        js = json.load(open(f'{ROOT}/tools/ui_audit_states.json'))['states']
        ev = json.load(open(f'{ROOT}/data/events.json'))
        opts = "{gold: 200, relics: ['REL_lucky_antenna']}"
    else:
        js = json.load(open(f'{ROOT}/tools/ui_audit_states_v2.json'))['states']
        ev = json.load(open(f'{ROOT}/data/v2/events.json'))
        opts = '{gold: 200}'
    evs = ev['events'] if isinstance(ev, dict) else ev
    for e in evs:
        js.append({'id': f"event_{e['id']}_pre", 'js': f"await __ua.event('{e['id']}', null, {{gold: 200}});"})
        for i in range(len(e['choices'])):
            js.append({'id': f"event_{e['id']}_c{i}", 'js': f"await __ua.event('{e['id']}', {i}, {opts});", 'event': True})
    return js


PICK_JS = """async (n) => {
  const tf = window.__tf; const cur = tf.scenes.current();
  if (!cur || cur.id !== 'pouchView' || !cur.scene.debugCells) return { ok: false };
  const tap = (c) => { for (const t of ['pointermove', 'pointerdown', 'pointerup']) tf.scenes.dispatchInput({ type: t, x: c.x, y: c.y, button: 0, pointerType: 'mouse' }); };
  const cells = cur.scene.debugCells().filter((c) => c.cand);
  if (!cells.length) return { ok: false, why: 'no candidate cell' };
  tap(cells[0]);
  await window.__ua.sleep(300);
  if (n > 1) {
    const c2 = cur.scene.debugCells().filter((c) => c.cand && c.inst !== cells[0].inst);
    if (c2.length) { tap(c2[0]); await window.__ua.sleep(300); }
  }
  return { ok: true };
}"""


CONFIRM_JS = """async () => {
  const tf = window.__tf; const verbs = ['앞면', '합성', '제거', '강화', '변환', '교환', '선택'];
  const w = tf.widgets().find((x) => x.type === 'button' && !x.disabled && verbs.some((v) => x.label === v || x.label.startsWith(v + ' ') || x.label.endsWith(' ' + v)) && !x.label.endsWith('만'));
  if (w) tf.click(w.label);
  await window.__ua.sleep(600);
}"""


def drive_pick(page, sid):
    """pending 코인 대상 선택(pouchView pick)이 열려 있으면 후보를 눌러 '선택 직후' 상태를 검사 대상으로 만든다."""
    kind = page.evaluate("() => { const r = window.__tf.ctx.state.run; return r && r.pending ? r.pending.kind : null; }")
    if kind not in ('upgradeFace', 'removeCoin', 'merge', 'transform', 'swapFaces'):
        return []
    return [(f'{sid}@sel', 'picked:2' if kind == 'merge' else 'picked:1'), (f'{sid}@done', 'confirm')]


def battle_check(page):
    """전투 씬은 캔버스 직접 그리기 — k2 훅의 조작 좌표(손패·던지기·콜·메뉴·소모품·유물)가 캔버스 안인지 본다."""
    r = page.evaluate("() => (window.__tf.c1 ? { v2: true, ...window.__tf.c1.rects() } : (window.__tf.k2 ? window.__tf.k2.rects() : null))")
    if not r:
        return [('필수버튼', 'battle', 'k2/c1 훅 없음')]
    if r.get('v2'):
        return battle_check_v2(r)
    pts = []
    for k in ('hand', 'table', 'items', 'relics', 'enemies'):
        # 허용: 유물은 한 줄에 다 안 들어가면 '+N' 트레이로 접히므로 줄 밖(x>=640)은 그려지지 않는다
        pts += [(f'{k}[{i}]', e['cx'], e['cy']) for i, e in enumerate(r.get(k) or []) if not (k == 'relics' and e['cx'] >= CW)]
    for k in ('cashout', 'callH', 'callT', 'menu'):
        pts.append((k, r[k]['cx'], r[k]['cy']))
    return [('범위', n, f'({x},{y}) 캔버스 밖') for n, x, y in pts if not (0 <= x < CW and 0 <= y < CH)]


def battle_check_v2(r):
    """Rules v2 전투: 두 버튼·열기 게이지·던지기 직전 막대·핫 영역이 캔버스 안, 터치 영역 ≥40, 버튼끼리·손과 겹치지 않음."""
    v = []
    pts = []
    for k in ('hand', 'table', 'items', 'relics', 'enemies'):
        pts += [(f'{k}[{i}]', e['cx'], e['cy']) for i, e in enumerate(r.get(k) or []) if not (k == 'relics' and e['cx'] >= CW)]
    for k in ('throw', 'cashout', 'menu'):
        pts.append((k, r[k]['cx'], r[k]['cy']))
    v += [('범위', n, f'({x},{y}) 캔버스 밖') for n, x, y in pts if not (0 <= x < CW and 0 <= y < CH)]
    hot = {h['kind']: h for h in r.get('hot', [])}
    for k in ('throw', 'cashout', 'gauge', 'pile', 'menu'):
        if k not in hot:
            v.append(('필수버튼', k, '핫 영역 없음'))
    for k in ('throw', 'cashout'):
        h = hot.get(k)
        if h and (h['h'] < 40 or h['w'] < 40):
            v.append(('터치', k, f"터치 영역 {h['w']}x{h['h']} < 40"))
        if h and not (0 <= h['x'] and 0 <= h['y'] and h['x'] + h['w'] <= CW and h['y'] + h['h'] <= CH):
            v.append(('범위', k, '터치 영역이 캔버스 밖'))
    if 'throw' in hot and 'cashout' in hot and inter(hot['throw'], hot['cashout']):
        v.append(('겹침', 'throw/cashout', '터치 영역이 겹친다'))
    for i, e in enumerate(r.get('hand') or []):
        c = {'x': e['cx'] - 20, 'y': e['cy'] - 22, 'w': 40, 'h': 44}
        for k in ('throw', 'cashout'):
            if k in hot and inter(c, hot[k]):
                v.append(('겹침', f'hand[{i}]/{k}', '손 코인이 버튼 터치 영역과 겹친다'))
    ob = r.get('oddsBar')
    if ob and not (0 <= ob['x'] and ob['x'] + ob['w'] <= CW and ob['y'] + ob['h'] <= CH):
        v.append(('범위', 'oddsBar', f'막대가 캔버스 밖 {ob}'))
    for k in ('throw', 'cashout'):
        if ob and k in hot and inter(ob, hot[k]):
            v.append(('겹침', f'oddsBar/{k}', '던지기 직전 막대가 버튼과 겹친다'))
    return v


def rect_in(a, b):
    return a['x'] >= b['x'] and a['y'] >= b['y'] and a['x'] + a['w'] <= b['x'] + b['w'] and a['y'] + a['h'] <= b['y'] + b['h']


def inter(a, b):
    w = min(a['x'] + a['w'], b['x'] + b['w']) - max(a['x'], b['x'])
    h = min(a['y'] + a['h'], b['y'] + b['h']) - max(a['y'], b['y'])
    return max(0, w) * max(0, h)


def inr(r, x, y):
    return r['x'] <= x < r['x'] + r['w'] and r['y'] <= y < r['y'] + r['h']


def check(ws, info):
    v = []
    full = {'x': 0, 'y': 0, 'w': CW, 'h': CH}
    for w in ws:
        name = f"{w['type']}:{w['label'] or '-'}"
        if w['type'] != 'list' and not rect_in(w, full):
            v.append(('범위', name, f"x{w['x']} y{w['y']} w{w['w']} h{w['h']} 가 캔버스 밖"))
    click = [w for w in ws if not w['disabled'] and not w['noPointer'] and w['type'] in ('button', 'checkbox', 'slider', 'tabs')]
    for w in click:
        cx, cy = w['x'] + w['w'] // 2, w['y'] + w['h'] // 2
        if w['type'] == 'tabs':
            continue
        top = None
        for o in reversed(ws):
            if o['noPointer']:
                continue
            if inr(o['hit'] or o, cx, cy):
                top = o
                break
        if top is not None and top is not w and not any(a[0] in (top['type'], top['label']) and a[0] for a in ALLOW_OCCLUDED):
            v.append(('가림', f"{w['type']}:{w['label']}", f"중심 ({cx},{cy}) 최상단이 {top['type']}:{top['label']}"))
    btn = [w for w in ws if w['type'] == 'button' and not w['noPointer']]
    for i, a in enumerate(btn):
        for b in btn[i + 1:]:
            ar = min(a['w'] * a['h'], b['w'] * b['h'])
            if ar and inter(a, b) / ar >= 0.5:
                v.append(('겹침', f"{a['label']}↔{b['label']}", '버튼 영역 50% 이상 겹침'))
    stack = info.get('stack') or []
    labels = [w['label'] for w in ws if w['type'] == 'button']
    if info.get('scene') == 'pouchView' or (stack and stack[-1] == 'pouchView'):
        run = info.get('pending')
        if run:
            verbs = [l for l in labels if any(k in l for k in PICK_VERBS)]
            if not verbs:
                v.append(('필수버튼', 'pick', '코인 선택 모드에 확정 버튼(앞면/뒷면/선택/합성…)이 없음'))
    if not any(not w['disabled'] and w['type'] in ('button', 'checkbox') for w in ws) and info.get('scene') not in ('login', 'battle'):  # 로그인은 DOM 폼
        v.append(('필수버튼', info.get('scene'), '활성 버튼이 하나도 없음(갇힘)'))
    return v


def main():
    states = load_states()
    if ONLY:
        states = [s for s in states if ONLY in s['id']]
    if '--quick' in FLAGS:
        states = [s for s in states if not s['id'].startswith('event_') or s['id'].endswith(('_c0', '_pre'))]
    page_js = open(f'{ROOT}/tools/ui_audit_page.js').read()
    report = []
    with sync_playwright() as p:
        br = p.chromium.launch()
        for (W, H, touch) in RESOLUTIONS:
            ctxb = br.new_context(viewport={'width': W, 'height': H}, has_touch=touch, is_mobile=touch, bypass_csp=True)
            page = ctxb.new_page()
            errs = []
            page.on('pageerror', lambda e: errs.append(str(e)))
            page.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
            page.goto(f'{BASE}/?debug=1' + ('&rules=1' if V1 else ''))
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
            if H > W:  # 세로: 가로 안내 오버레이 → 세로로 계속하기
                try:
                    page.click('#rotate-skip', timeout=2000)
                except Exception:
                    pass
            vp_ok = page.evaluate('() => window.__ua.canvasRect()')
            vv = []
            if vp_ok['x'] < -1 or vp_ok['y'] < -1 or vp_ok['x'] + vp_ok['w'] > vp_ok['vw'] + 1 or vp_ok['y'] + vp_ok['h'] > vp_ok['vh'] + 1:
                vv.append(('뷰포트', 'canvas', '캔버스가 화면 밖: ' + json.dumps(vp_ok)))
            if vp_ok['w'] < 300:
                vv.append(('뷰포트', 'canvas', '캔버스 폭이 너무 작음: %d' % vp_ok['w']))
            report.append({'res': f'{W}x{H}', 'state': '_viewport', 'canvas': vp_ok, 'violations': vv})
            print(('FAIL ' if vv else 'ok   ') + '%dx%d viewport canvas=%dx%d@(%d,%d)' % (W, H, vp_ok['w'], vp_ok['h'], vp_ok['x'], vp_ok['y']), flush=True)
            # 작은 해상도는 도메인이 같은 논리 좌표라 대표 상태만(전수는 1280×720·844×390·390×844)
            full = (W, H) in ((1280, 720), (844, 390), (390, 844)) or '--all' in FLAGS
            for st in states:
                if not full and not (st['id'] in ('title', 'hub', 'map1', 'battle', 'battle_v2', 'shop', 'rest', 'event_EV_forge_of_faces_c0', 'event_EV_coin_well_c0')):
                    continue
                try:
                    page.evaluate(f"async () => {{ {st['js']} }}")
                    time.sleep(0.5)
                    if st.get('tabs'):
                        n = page.evaluate('() => window.__ua.tabCount()')
                        subs = [(f"{st['id']}#tab{i}", i) for i in range(n)]
                    else:
                        subs = [(st['id'], None)]
                    if st.get('event'):
                        subs += drive_pick(page, st['id'])
                    for sid, ti in subs:
                        if isinstance(ti, str) and ti.startswith('picked'):
                            page.evaluate(PICK_JS, int(ti.split(':')[1]))
                            time.sleep(0.3)
                        if ti == 'confirm':
                            page.evaluate(CONFIRM_JS)
                            time.sleep(0.9)
                        if isinstance(ti, int):
                            page.evaluate('(i) => window.__ua.tab(i)', ti)
                        # 이벤트 pending 은 pouchView 가 push 되어 있다 — 위젯 훅은 최근 갱신된 UI 만 본다
                        time.sleep(0.45)
                        ws = page.evaluate('() => window.__tf.widgets()')
                        info = page.evaluate('() => ({ ...window.__ua.sceneInfo(), pending: !!(window.__tf.ctx.state.run && window.__tf.ctx.state.run.pending) })')
                        vs = check(ws, info)
                        if info['scene'] == 'battle':  # v1(k2 훅)·v2(c1 훅) 공용
                            vs = [x for x in vs if x[0] != '필수버튼'] + battle_check(page)
                        entry = {'res': f'{W}x{H}', 'state': sid, 'scene': info['scene'], 'n': len(ws), 'violations': vs}
                        report.append(entry)
                        shot = ('--shots' in FLAGS and full) or vs
                        if shot and ((W, H) in ((1280, 720), (844, 390))):
                            page.screenshot(path=f'{OUT}/{sid}_{W}x{H}.png')
                        print(('FAIL ' if vs else 'ok   ') + f'{W}x{H} {sid} [{info["scene"]}] n={len(ws)}' + ''.join(f'\n       {k} {n}: {m}' for k, n, m in vs), flush=True)
                except Exception as e:  # noqa: BLE001
                    report.append({'res': f'{W}x{H}', 'state': st['id'], 'error': str(e)[:300]})
                    print(f'ERR  {W}x{H} {st["id"]}: {str(e)[:200]}', flush=True)
            if errs:
                report.append({'res': f'{W}x{H}', 'state': '_console', 'errors': errs[:20]})
            ctxb.close()
        br.close()
    json.dump(report, open(f'{OUT}/audit.json', 'w'), ensure_ascii=False, indent=1)
    bad = [r for r in report if r.get('violations') or r.get('error')]
    nviol = sum(len(r.get('violations', [])) for r in report)
    print(f'\n검사 {len([r for r in report if "violations" in r])}건, 위반 {nviol}건(상태 {len(bad)}), 오류 {len([r for r in report if r.get("error")])}건')
    sys.exit(1 if bad else 0)


main()
