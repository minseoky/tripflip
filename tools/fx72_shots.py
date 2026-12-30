"""FX72 캡처: 적 3마리 줄(HP 자릿수·방어 조합) + 겹침 표(실측 글꼴 폭).
usage: docker run --rm --network host -v /home/agent/work/tripflip:/w -w /w lunch-pw:1 python3 tools/fx72_shots.py [BASE] --prefix=before|after
결과: out/fx72/<prefix>_<pc1280|pc1366|touch>_<장면>_<조합>.png, out/fx72/overlap_<prefix>.json(표)"""
import json
import sys
import time
sys.path.insert(0, '/w/tools')
from playwright.sync_api import sync_playwright
from fx41_lib import S

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://localhost:8368')
PREFIX = next((a.split('=', 1)[1] for a in sys.argv if a.startswith('--prefix=')), 'after')
SCENES = [('normal3', 'combat', 3), ('elite3', 'elite', 3), ('choir', 'boss', 3)]
# 조합: 적별 (hp, maxHp, block)
COMBOS = [
    ('c1_hp1to3_noblk', [(8, 8, 0), (45, 45, 0), (99, 120, 0)]),
    ('c2_blk_mix', [(12, 12, 8), (60, 60, 25), (150, 150, 140)]),
    ('c3_wide', [(7, 7, 3), (100, 100, 0), (100, 100, 120)]),
    ('c4_big', [(88, 88, 6), (123, 123, 123), (999, 999, 99)]),
]
MODES = [('pc1280', 1280, 720, False), ('pc1366', 1366, 768, False), ('touch', 844, 390, True)]
TABLE = """async (legacy) => {
  const m = await import('/src/client/battle/v2/hpbar_model.js');
  const t = await import('/src/client/text.js');
  const CX = { 1: [500], 2: [440, 560], 3: [392, 488, 584] };
  const gap = (a, b) => Math.max(a.x - (b.x + b.w), b.x - (a.x + a.w), a.y - (b.y + b.h), b.y - (a.y + a.h));
  const rows = []; let total = 0;
  for (const n of [1, 2, 3]) for (const hp of [9, 45, 123, 999]) for (const blk of [0, 5, 48, 120]) for (const chipW of [0, 40, 70, n >= 3 && !legacy ? 84 : 90]) {
    total++;
    const hpTxt = `${hp}/${hp}`;
    const ls = CX[n].map((cx) => m.enemyOverheadLayout({ cx, n, boss: false, by: 60, hpW: t.measureText(hpTxt, 'sm'), blockW: blk ? t.measureText(String(blk), 'sm') : 0, chipW, legacy, pitch: n === 2 ? 120 : 0 }));
    let min = 99, worst = null;
    for (let i = 0; i + 1 < ls.length; i++) for (const ka of ['bar', 'hp', 'block', 'chip']) for (const kb of ['bar', 'hp', 'block', 'chip']) {
      const a = ls[i][ka], b = ls[i + 1][kb]; if (!a || !b) continue;
      const g = gap(a, b); if (g < min) { min = g; worst = `${i}.${ka}↔${i + 1}.${kb}`; }
    }
    if (min <= 2) rows.push({ n, hp: hpTxt, block: blk, chipW, gap: min, pair: worst });
  }
  return { total, overlapOrLE2: rows.length, rows };
}"""

with sync_playwright() as pw:
    br = pw.chromium.launch()
    table_done = False
    for mode, w, h, touch in MODES:
        ctx = br.new_context(viewport={'width': w, 'height': h}, has_touch=touch, is_mobile=touch, bypass_csp=True)
        if PREFIX == 'before' and '--tableonly' not in sys.argv:  # HEAD 의 stage.js·shop.js 를 대신 내려준다(git show HEAD:… → out/fx72/head)
            for fn, pat in (('stage.js', '**/src/client/battle/v2/stage.js*'), ('shop.js', '**/src/client/scenes/shop.js*')):
                ctx.route(pat, lambda route, request=None, fn=fn: route.fulfill(path=f'/w/out/fx72/head/{fn}', content_type='text/javascript'))
        s = S(ctx.new_page(), touch, BASE, '/w/out/fx72', 'x')
        s.boot()
        if not table_done:
            has_model = s.page.evaluate("async () => { const m = await import('/src/client/battle/v2/hpbar_model.js'); return !!m.enemyOverheadLayout; }")
            if has_model:
                res = s.page.evaluate(TABLE, PREFIX == 'before')
                json.dump(res, open(f'/w/out/fx72/overlap_{PREFIX}.json', 'w'), ensure_ascii=False, indent=1)
                print('table', PREFIX, res['total'], 'cases;', res['overlapOrLE2'], 'overlap/≤2px')
            table_done = True
        if '--tableonly' in sys.argv:
            break
        s.js("const m = await import('/src/client/explain/schedule.js'); const tf = __ua.tf(); for (const id of ['firstBattle', 'secondBattle']) { tf.ctx.state.patchSettings(m.hintSeenPatch(tf.ctx.state.settings, id)); }")
        for name, kind, act in SCENES:
            n = 0
            for attempt in range(6 if kind != 'boss' else 1):
                a = act if kind == 'boss' else (attempt % 3) + 1
                s.js(f"await __ua.newRun({{act: {a}}}); await __ua.node('{kind}', {{keep: true}}); await __ua.sleep(2500);")
                for _ in range(20):
                    if s.page.evaluate("() => window.__tf.c1 ? window.__tf.c1.rects().hand.length : 0"):
                        break
                    time.sleep(0.5)
                s.page.evaluate("() => window.__tf.c1.skip()")
                time.sleep(0.8)
                n = s.page.evaluate("() => window.__tf.fx72 ? window.__tf.fx72.n() : -1")
                if n >= 3:
                    break
            print(mode, name, 'enemies', n)
            if n < 3:
                continue
            for cname, vals in COMBOS:
                for i, (hp, mx, blk) in enumerate(vals[:n]):
                    s.page.evaluate(f"() => window.__tf.fx72.set({i}, {hp}, {mx}, {blk})")
                time.sleep(1.0)
                r = s.page.evaluate("() => window.__ua.canvasRect()")
                k = r['w'] / 640
                clip = {'x': r['x'] + 330 * k, 'y': r['y'] + 20 * k, 'width': 310 * k, 'height': 220 * k}
                s.page.screenshot(path=f'/w/out/fx72/{PREFIX}_{mode}_{name}_{cname}.png', clip=clip)
        print(mode, 'errors', s.errs[:3])
    br.close()
