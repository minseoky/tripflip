"""휴식 화면 소프트락 퍼저: 다양한 주머니 구성에서 회복·강화(모든 면)·합성(모든 쌍, 양쪽 순서)을 실제 씬 경로로 수행하고
항상 맵으로 나가는지(씬이 runMap 이 되는지) 확인한다. 사용: python3 tools/rest_fuzz.py <BASE> [trials]"""
import sys, time, json
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8240'
TR = int(sys.argv[2]) if len(sys.argv) > 2 else 40
import os
RELICS = os.environ.get('RELICS') == '1'
fails = []; errs = []

SETUP = """async ({seed, extra, hpFull, relic}) => {
  const P = await import('/src/shared/pouch.js');
  const tf = window.__tf; const c = tf.ctx.content; let r = tf.state.run;
  // 주머니: 종족 시작 주머니 + 같은 코인 중복(합성 후보) + 일부는 이미 합성/강화된 코인
  let pouch = r.pouch;
  const ids = c.raw ? [] : [];
  const pool = Object.keys(c.coins || {}).length ? Object.keys(c.coins) : null;
  const start = pouch.cards.map(x => x.id);
  for (let i = 0; i < extra; i++) { const id = start[(seed + i * 3) % start.length]; pouch = P.addCoin(c, pouch, id).pouch; }
  if (seed % 3 === 0) { // 일부 합성된 코인
    const cands = P.mergeCandidates(c, pouch); if (cands.length) { const g = cands[0]; pouch = P.mergeCoins(c, pouch, g.insts[0], g.insts[1]); }
  }
  if (seed % 4 === 1) { const ups = P.upgradableFaces(c, pouch); if (ups.length) pouch = P.upgradeFace(c, pouch, ups[0].inst, ups[0].face); }
  r = { ...r, pouch, screen: 'rest', rest: {}, battle: null, hp: hpFull ? r.maxHp : Math.max(1, r.maxHp - 20), relics: relic ? [...r.relics.filter(x => x !== relic), relic] : r.relics };
  tf.state.commitRun(r);
  tf.scenes.go('rest');
  return { n: pouch.cards.length, merges: P.mergeCandidates(c, pouch).length, ups: P.upgradableFaces(c, pouch).length };
}"""

HIDE_SHOW = """() => { for (const [st, hid] of [['hidden', true], ['visible', false]]) {
  Object.defineProperty(document, 'visibilityState', { value: st, configurable: true });
  Object.defineProperty(document, 'hidden', { value: hid, configurable: true });
  document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event(st === 'hidden' ? 'pagehide' : 'pageshow')); } }"""

with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={'width': 1280, 'height': 720}, bypass_csp=True)
    pg.on('console', lambda m: errs.append(m.text[:200]) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errs.append('PAGEERR ' + str(e)[:300]))
    pg.goto(f'{BASE}/?debug=1&rules=1'); pg.wait_for_function('() => window.__tfReady === true', timeout=25000); time.sleep(0.8)
    def click(label):
        return pg.evaluate('(l) => window.__tf.click(l)', label)
    def scene(): return pg.evaluate('() => window.__tf.scene()')
    for _ in range(40):
        if scene() == 'title': break
        time.sleep(0.2)
    click('시작하기'); time.sleep(0.6)
    pg.click('text=게스트로 시작'); time.sleep(1.0)
    click('새 런'); time.sleep(0.8); click('출발'); time.sleep(1.2)
    for _ in range(6):
        pg.evaluate('() => window.__tf.scenes.dispatchInput({type:"pointerdown",x:320,y:200,button:0,pointerType:"mouse"})'); time.sleep(0.15)
        pg.evaluate('() => window.__tf.scenes.dispatchInput({type:"pointerup",x:320,y:200,button:0,pointerType:"mouse"})'); time.sleep(0.15)
    print('scene after start:', scene())
    snap = pg.evaluate('() => JSON.stringify(window.__tf.state.run)')
    def reset():
        pg.evaluate('(s) => { window.__tf.state.commitRun(JSON.parse(s)); }', snap)
    cases = 0
    relic_ids = pg.evaluate('() => Object.keys(window.__tf.ctx.content.raw ? {} : {})') if False else None
    RELIC_LIST = pg.evaluate("() => window.__tf.ctx.raw.relics.relics.map(r => r.id)") if RELICS else [None]
    for RELIC in RELIC_LIST:
     for t in range(TR):
         reset()
         info = pg.evaluate(SETUP, {'seed': t, 'extra': 2 + t % 5, 'hpFull': t % 5 == 0, 'relic': RELIC})
         time.sleep(1.5)
         # 후보 열거
         acts = pg.evaluate("""async () => { const P = await import('/src/shared/pouch.js'); const tf = window.__tf; const c = tf.ctx.content; const r = tf.state.run;
           const ups = P.upgradableFaces(c, r.pouch); const mc = P.mergeCandidates(c, r.pouch);
           const pairs = []; for (const g of mc) for (let i = 0; i < g.insts.length; i++) for (let j = 0; j < g.insts.length; j++) if (i !== j) pairs.push([g.insts[i], g.insts[j]]);
           return { ups: ups.slice(0, 3), pairs: pairs.slice(0, 4) }; }""")
         plan = [('heal', None)] + [('upgrade', u) for u in acts['ups']] + [('merge', pr) for pr in acts['pairs']]
         for kind, arg in plan:
             reset(); pg.evaluate(SETUP, {'seed': t, 'extra': 2 + t % 5, 'hpFull': t % 5 == 0, 'relic': RELIC}); time.sleep(1.0)
             idx = {'heal': 0, 'upgrade': 1, 'merge': 2}[kind]
             ws = [w for w in pg.evaluate('() => window.__tf.widgets()') if w['w'] == 188 and w['h'] == 82]
             w = ws[idx]; x, y = w['x'] + 90, w['y'] + 40
             for ty in ('pointermove', 'pointerdown', 'pointerup'):
                 pg.evaluate('([ty,x,y]) => window.__tf.scenes.dispatchInput({type:ty,x,y,button:0,pointerType:"mouse"})', [ty, x, y])
             time.sleep(0.6)
             if kind != 'heal':
                 if scene() != 'pouchView':
                     fails.append((t, kind, 'pouchView 안 열림', scene())); continue
                 res = {'inst': arg['inst'], 'face': arg['face']} if kind == 'upgrade' else {'a': arg[0], 'b': arg[1]}
                 pg.evaluate('(r) => window.__tf.scenes.pop(r)', res)
             cases += 1
             ok = False
             for _ in range(40):
                 time.sleep(0.2)
                 if scene() == 'runMap': ok = True; break
             if not ok:
                 st = pg.evaluate('() => ({screen: window.__tf.state.run.screen, scene: window.__tf.scene()})')
                 fails.append((t, kind, json.dumps(arg), st))
         # K9: 경로 변형 — 뒤로가기 후 재선택 / 선택 중 창 크기 변경 / 선택 중 탭 숨김·복귀 (이 세 경우에도 결과 → 맵)
         if (t < 8 and RELIC is None) or (t < 2 and RELIC):
             def tap_card(idx):
                 ws = [w for w in pg.evaluate('() => window.__tf.widgets()') if w['w'] == 188 and w['h'] == 82]
                 w = ws[idx]; x, y = w['x'] + 90, w['y'] + 40
                 for ty in ('pointermove', 'pointerdown', 'pointerup'):
                     pg.evaluate('([ty,x,y]) => window.__tf.scenes.dispatchInput({type:ty,x,y,button:0,pointerType:"mouse"})', [ty, x, y])
             for kind, arg in [(k, a) for k, a in plan if k != 'heal'][:6:3]:
                 idx = {'upgrade': 1, 'merge': 2}[kind]
                 res = {'inst': arg['inst'], 'face': arg['face']} if kind == 'upgrade' else {'a': arg[0], 'b': arg[1]}
                 for variant in ('back', 'resize', 'hide'):
                     reset(); pg.evaluate(SETUP, {'seed': t, 'extra': 2 + t % 5, 'hpFull': t % 5 == 0, 'relic': RELIC}); time.sleep(0.9)
                     tap_card(idx); time.sleep(0.5)
                     if scene() != 'pouchView':
                         fails.append((t, kind, variant, 'pouchView 안 열림', scene())); continue
                     if variant == 'back':
                         pg.evaluate('() => window.__tf.scenes.pop(null)'); time.sleep(0.4)
                         if scene() != 'rest':
                             fails.append((t, kind, variant, '취소 후 rest 아님', scene())); continue
                         tap_card(idx); time.sleep(0.5)
                         if scene() != 'pouchView':
                             fails.append((t, kind, variant, '재선택 pouchView 안 열림', scene())); continue
                     elif variant == 'resize':
                         pg.set_viewport_size({'width': 900, 'height': 500}); time.sleep(0.4)
                         pg.set_viewport_size({'width': 390, 'height': 844}); time.sleep(0.4)
                         pg.set_viewport_size({'width': 1280, 'height': 720}); time.sleep(0.4)
                     else:
                         pg.evaluate(HIDE_SHOW)
                         time.sleep(0.4)
                     if scene() != 'pouchView':
                         fails.append((t, kind, variant, '변형 후 pouchView 이탈', scene())); continue
                     pg.evaluate('(r) => window.__tf.scenes.pop(r)', res)
                     cases += 1
                     ok = False
                     for _ in range(40):
                         time.sleep(0.2)
                         if scene() == 'runMap': ok = True; break
                     if not ok:
                         fails.append((t, kind, variant, json.dumps(arg), pg.evaluate('() => ({screen: window.__tf.state.run.screen, scene: window.__tf.scene()})')))
    print('cases', cases, 'fails', len(fails)); [print(' FAIL', f) for f in fails[:15]]
    print('console errors', len(errs)); [print('  ', e) for e in errs[:8]]
    b.close()
sys.exit(1 if fails else 0)
