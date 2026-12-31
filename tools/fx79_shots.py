"""FX79 캡처(터치 844×390): 손패 코인 한 번 탭(기본 툴팁) → 두 번 탭(선택·막대)에서 앞·뒤·잭팟 확률 표기가 같은가, 보정된 숫자가 굵은가.
usage: docker run --rm --network host -v /home/agent/work/tripflip:/w -w /w lunch-pw:1 python3 tools/fx79_shots.py [BASE]
결과: out/fx79/<case>_{tap1,tap2}.png + 툴팁 행(pct·bold) 출력. case = heat0 | heat6 | bless(축복2) | jinx(징크스2+열기6)"""
import sys
import time
sys.path.insert(0, '/w/tools')
from playwright.sync_api import sync_playwright
from fx41_lib import S

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://localhost:8384')
OUT = '/w/out/fx79'
CASES = {
    'plain': {'heat': 0, 'st': {}, 'mod': {}, 'sp': 'SP_carapace'},
    'heat0': {'heat': 0, 'st': {}, 'mod': {'headsBonus': 0, 'jackpotBonus': 0}},
    'heat6': {'heat': 6, 'st': {}, 'mod': {'headsBonus': 0, 'jackpotBonus': 0}},
    'bless': {'heat': 0, 'st': {'blessed': 2}, 'mod': {'headsBonus': 0, 'jackpotBonus': 3}},
    'jinx': {'heat': 6, 'st': {'jinx': 2}, 'mod': {'headsBonus': 0, 'jackpotBonus': 0}},
}
START = """
async () => {
  const tf = window.__tf; const ctx = tf.ctx;
  const rules = await import('/src/client/rules.js');
  const c2 = ctx.contentV2; const v2 = await import('/src/shared/v2/index.js');
  const C = %s;
  let { run } = v2.createRun(c2, { seed: 7, speciesId: C.sp || 'SP_glim', dose: 0 });
  const n = run.map.nodes.filter((x) => x.type === 'combat')[0];
  run.map.start.push(n.id);
  const r = rules.dispatchRun(c2, run, { type: 'selectNode', node: n.id });
  const b = r.run.battle;
  b.player.heat = C.heat;
  Object.assign(b.player.statuses, C.st);
  Object.assign(b.modifiers, C.mod);
  ctx.state.commitRun(r.run);
  tf.scenes.go('battle', { events: r.battleEvents });
  return { ok: true };
}
"""
import json

with sync_playwright() as pw:
    br = pw.chromium.launch()
    for name, case in CASES.items():
        ctx = br.new_context(viewport={'width': 844, 'height': 390}, has_touch=True, is_mobile=True, device_scale_factor=2, bypass_csp=True)
        page = ctx.new_page()
        s = S(page, True, BASE, OUT, name)
        s.boot()
        page.evaluate("() => window.__tf.state.patchSettings({ tutorialHints: false, tutorialDone: true, reduceFx: false })")
        print(name, page.evaluate(START % json.dumps(case)))
        for _ in range(30):
            if page.evaluate("() => window.__tf.c1 ? window.__tf.c1.rects().hand.length : 0"):
                break
            time.sleep(0.5)
        page.evaluate("() => window.__tf.c1.skip()")
        time.sleep(1.2)
        hand = page.evaluate("() => window.__tf.c1.rects().hand")
        h = hand[0]
        for step in (1, 2):
            (s.tap if step == 1 else s.dtap)(h['cx'], h['cy'], 0.7)
            s.shot(f'{name}_tap{step}')
            row = page.evaluate("() => { const t = window.__tf.coinTipLast; return t ? { level: t.level, name: t.name, odds: t.rows.filter(r => r.kind === 'oddsText' || r.kind === 'odds').map(r => ({ pct: r.pct, bold: r.bold })) } : null; }")
            bar = page.evaluate("() => (window.__tf.c1.barText && window.__tf.c1.barText()) || null")
            print(name, f'tap{step}', row, bar)
        page.evaluate("(i) => { window.__tf.c1.S.sel = i; }", h['inst'])  # 두 번 탭(선택) 상태를 직접 건다 — 막대 확인용
        time.sleep(0.6)
        s.shot(f'{name}_selected')
        print(name, 'errors', s.errs[:3])
        ctx.close()
    br.close()
