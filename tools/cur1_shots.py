"""CUR1 캡처: 저주 코인이 든 주머니로 턴 시작 장면(v2·v1)을 out/cur1/*.png 로 남긴다.
usage: BASE=http://localhost:8273 python3 tools/cur1_shots.py [pc|touch]"""
import sys
import time
sys.path.insert(0, '/w/tools')
from playwright.sync_api import sync_playwright
import c1_lib as L

MODE = sys.argv[1] if len(sys.argv) > 1 else 'pc'
VP = {'width': 1280, 'height': 720} if MODE == 'pc' else {'width': 844, 'height': 390}
OUT = '/w/out/cur1'

V1_START = """
async ({pouch, seed}) => {
  const tf = window.__tf; const ctx = tf.ctx;
  const rules = await import('/src/client/rules.js');
  let r0 = rules.createRun(ctx.content, { seed, speciesId: 'SP_glim', dose: 0 }, ctx);
  let run = r0.run || r0;
  run.pouch = { ...run.pouch, cards: pouch.map((id, i) => ({ inst: 'k' + (i + 1), id, up: { H: 0, T: 0 }, merged: false })), nextInst: pouch.length + 1 };
  const n = run.map.nodes.find((x) => x.type === 'combat');
  run.map.start.push(n.id);
  const r = rules.dispatchRun(ctx.content, run, { type: 'selectNode', node: n.id });
  ctx.state.commitRun(r.run);
  tf.scenes.go('battle', { events: r.battleEvents });
  return { ok: r.run.screen, v: r.run.rulesVersion };
}
"""


def run(rules2):
    with sync_playwright() as pw:
        b = pw.chromium.launch()
        kw = {'viewport': VP, 'bypass_csp': True}
        if MODE == 'touch':
            kw.update({'has_touch': True, 'is_mobile': True, 'device_scale_factor': 2})
        ctx = b.new_context(**kw)
        page = ctx.new_page()
        c = L.C1(page)
        c.boot(rules=rules2)
        tag = f'{MODE}_{"v2" if rules2 else "v1"}'
        pouch = ['CUR_bad_vibe', 'CUR_lead_slug', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_shell', 'BAS_shell', 'BAS_jab']
        if rules2:
            page.evaluate("() => { if (window.__tf.c1) delete window.__tf.c1; }")
            r = page.evaluate(L.START_JS, {'species': 'SP_glim', 'seed': 7, 'act': 1, 'kind': 'combat', 'pouch': pouch, 'hp': None, 'relics': None, 'enemies': None, 'touch': False})
        else:
            r = page.evaluate(V1_START, {'pouch': pouch, 'seed': 7})
        print(tag, r)
        hook = 'c1' if rules2 else 'k2'
        page.evaluate("(h) => new Promise((res) => { const f = () => { if (window.__tf[h]) { window.__tf[h].freeze(); res(); } else requestAnimationFrame(f); }; f(); })", hook)
        for i, n in enumerate([40, 15, 12, 12, 12, 12, 12, 12, 12, 12, 40, 80]):
            page.evaluate(f"(n) => window.__tf.{hook}.step(n)", n)
            page.screenshot(path=f'{OUT}/{tag}_{i}.png')
        page.evaluate(f"() => window.__tf.{hook}.thaw()")
        print(tag, 'errors', c.errors[:5])
        b.close()


run(True)
run(False)
