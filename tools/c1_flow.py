"""C1: v2 런 흐름 캡처(맵 → 전투 → 보상 → 상점·휴식·이벤트 → 주머니). out/c1/flow_*.png.
usage: python3 tools/c1_flow.py [pc|touch]"""
import sys
import time
sys.path.insert(0, '/w/tools')
from playwright.sync_api import sync_playwright
import c1_lib as L

MODE = sys.argv[1] if len(sys.argv) > 1 else 'pc'
VP = {'width': 1280, 'height': 720} if MODE == 'pc' else {'width': 844, 'height': 390}

GO = """
async ({kind, seed}) => {
  const tf = window.__tf; const ctx = tf.ctx;
  const rules = await import('/src/client/rules.js');
  const nav = await import('/src/client/nav.js');
  let run = ctx.state.run;
  if (!run) {
    const r = rules.createRun(ctx.content, { seed, speciesId: 'SP_glim', dose: 0 }, ctx);
    run = r.run; ctx.state.commitRun(run);
  }
  const acts = rules.legalRunActions(ctx.content, run);
  let a = acts.find((x) => x.type === 'selectNode' && x.nodeType === kind) || acts.find((x) => x.type === 'selectNode');
  if (kind === 'map') { tf.scenes.go('runMap'); return { ok: true, screen: run.screen, v: run.rulesVersion }; }
  const nodes = run.map.nodes;
  const want = acts.filter((x) => x.type === 'selectNode').map((x) => ({ x, n: nodes.find((n) => n.id === x.node) }));
  const pick = want.find((w) => w.n && w.n.type === kind) || want[0];
  if (!pick) return { ok: false, acts: acts.map((x) => x.type) };
  const r = rules.dispatchRun(ctx.content, run, pick.x);
  ctx.state.commitRun(r.run);
  tf.scenes.go(nav.sceneForRunScreen(r.run.screen), { events: r.battleEvents });
  return { ok: true, screen: r.run.screen, node: pick.n && pick.n.type, v: r.run.rulesVersion };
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
    print(page.evaluate(GO, {'kind': 'map', 'seed': 11}))
    time.sleep(1.2)
    c.shot(f'flow_{MODE}_01_map')
    print(page.evaluate(GO, {'kind': 'combat', 'seed': 11}))
    time.sleep(1.5)
    c.shot(f'flow_{MODE}_02_battle')
    print(page.evaluate("() => window.__tf.autoWinV2 && window.__tf.autoWinV2()"))
    time.sleep(1.5)
    c.shot(f'flow_{MODE}_03_after')
    s = page.evaluate("() => window.__tf.scenes.current().id")
    print('scene', s)
    for i in range(6):
        time.sleep(0.6)
        s = page.evaluate("() => window.__tf.scenes.current().id")
        c.shot(f'flow_{MODE}_04_{i}_{s}')
        if s == 'reward':
            break
    print(c.errors[:10])
    b.close()
