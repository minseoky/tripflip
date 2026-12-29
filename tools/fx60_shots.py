"""FX60 캡처: 체력·방어도 막대. usage: bash tools/fx60_srv.sh start; docker run --rm --network host -v /home/agent/work/tripflip:/w -w /w lunch-pw:1 python3 tools/fx60_shots.py [BASE] --prefix=before|after
결과: out/fx60/<prefix>_<모드>_<장면>_<상태>.png"""
import sys
import time
sys.path.insert(0, '/w/tools')
from playwright.sync_api import sync_playwright
from fx41_lib import S

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://localhost:8356')
PREFIX = next((a.split('=', 1)[1] for a in sys.argv if a.startswith('--prefix=')), 'after')
HAS_HOOK = PREFIX != 'before'
SCENES = [('a1', 'combat', 1), ('a2', 'combat', 2), ('a3boss', 'boss', 3), ('a3elite', 'elite', 3)]
# (이름, 내 체력 비율, 내 방어 비율, 적 체력 비율, 적 방어 비율)
STATES = [('full', 1, 0, 1, 0), ('mid_blk_small', 0.5, 0.15, 0.6, 0.15), ('low_blk_mid', 0.2, 0.5, 0.25, 0.5), ('low_blk_over', 0.2, 1.4, 0.25, 1.4)]

with sync_playwright() as pw:
    br = pw.chromium.launch()
    for touch in (False, True):
        w, h = (844, 390) if touch else (1280, 720)
        ctx = br.new_context(viewport={'width': w, 'height': h}, has_touch=touch, is_mobile=touch, bypass_csp=True)
        s = S(ctx.new_page(), touch, BASE, '/w/out/fx60', 'x')
        s.boot()
        mode = 'touch' if touch else 'pc'
        s.js("const m = await import('/src/client/explain/schedule.js'); const tf = __ua.tf();"
             " for (const id of ['firstBattle', 'secondBattle']) { tf.ctx.state.patchSettings(m.hintSeenPatch(tf.ctx.state.settings, id)); }")
        for name, kind, act in SCENES:
            s.js(f"await __ua.newRun({{act: {act}}}); await __ua.node('{kind}', {{keep: true}}); await __ua.sleep(2500);")
            for _ in range(20):
                if s.page.evaluate("() => window.__tf.c1 ? window.__tf.c1.rects().hand.length : 0"):
                    break
                time.sleep(0.5)
            s.page.evaluate("() => window.__tf.c1.skip()")
            time.sleep(0.8)
            if not HAS_HOOK:
                s.shot(f'{PREFIX}_{mode}_{name}_start')
                continue
            for sn, ph, pb, eh, eb in STATES:
                s.page.evaluate(f"() => window.__tf.fx60.set({ph}, {pb}, {eh}, {eb})")
                time.sleep(1.2)
                s.shot(f'{PREFIX}_{mode}_{name}_{sn}')
        print(mode, 'errors', s.errs[:3])
    br.close()
