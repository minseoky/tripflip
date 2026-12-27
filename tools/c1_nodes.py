"""C1: v2 런의 모든 노드 종류 화면이 열리는지(콘솔 오류 없이) 확인하고 캡처한다. out/c1/node_<mode>_<kind>.png"""
import sys
import time
sys.path.insert(0, '/w/tools')
from playwright.sync_api import sync_playwright
import c1_lib as L

MODE = sys.argv[1] if len(sys.argv) > 1 else 'pc'
VP = {'width': 1280, 'height': 720} if MODE == 'pc' else {'width': 844, 'height': 390}

GO = """
async ({kind, seed, act}) => {
  const tf = window.__tf; const ctx = tf.ctx;
  const rules = await import('/src/client/rules.js');
  const rm = await import('/src/shared/runmap.js');
  const nav = await import('/src/client/nav.js');
  ctx.state.endRun && ctx.state.endRun();
  const r0 = rules.createRun(ctx.content, { seed, speciesId: 'SP_glim', dose: 0 }, ctx);
  let run = r0.run;
  ctx.state.commitRun(run);
  const c2 = ctx.content;
  if (act > 1) { const gm = rm.generateMap(c2, { act, rngState: run.rng.map }); run = { ...run, act, map: gm.map, rng: { ...run.rng, map: gm.rngState } }; ctx.state.commitRun(run); }
  const nodes = run.map.nodes;
  const n = nodes.find((x) => x.type === kind);
  if (!n) return { ok: false, why: 'no node ' + kind };
  run.map.start.push(n.id);
  const r = rules.dispatchRun(c2, run, { type: 'selectNode', node: n.id });
  ctx.state.commitRun(r.run);
  tf.scenes.go(nav.sceneForRunScreen(r.run.screen), { events: r.battleEvents });
  return { ok: true, screen: r.run.screen, v: r.run.rulesVersion, kind };
}
"""

with sync_playwright() as pw:
    b = pw.chromium.launch()
    kw = {'viewport': VP, 'bypass_csp': True}
    if MODE == 'touch':
        kw.update({'has_touch': True, 'is_mobile': True, 'device_scale_factor': 2})
    ctx = b.new_context(**kw)
    page = ctx.new_page()
    c = L.C1(page)
    c.boot()
    bad = 0
    for kind, act in [('shop', 1), ('rest', 1), ('event', 1), ('elite', 1), ('boss', 1), ('combat', 2), ('elite', 2), ('boss', 3)]:
        n0 = len(c.errors)
        r = page.evaluate(GO, {'kind': kind, 'seed': 21, 'act': act})
        time.sleep(1.6)
        c.shot(f'node_{MODE}_{kind}{act}')
        sc = page.evaluate("() => window.__tf.scenes.current() && window.__tf.scenes.current().id")
        new = c.errors[n0:]
        print(kind, act, r, sc, new[:3])
        if new or not r.get('ok'):
            bad += 1
    print('BAD', bad)
    b.close()
