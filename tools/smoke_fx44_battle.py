"""FX44 전투 스모크: 손패의 ★ 배지(운세 팽이·혜성)와 기본/상세 툴팁의 잭팟 줄 캡처.
usage: bash tools/fx44_srv.sh start; docker run --rm --network host -v /home/agent/work/tripflip:/w -w /w lunch-pw:1 python3 tools/smoke_fx44_battle.py [BASE] [--touch] [--prefix=a]
결과: out/fx44/<prefix>_battle_<모드>_*.png"""
import sys
import time
sys.path.insert(0, '/w/tools')
from playwright.sync_api import sync_playwright
from fx41_lib import S

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://localhost:8321')
TOUCH = '--touch' in sys.argv
PREFIX = next((a.split('=', 1)[1] for a in sys.argv if a.startswith('--prefix=')), 'a')
POUCH = ['GLM_fortune_top', 'GLM_comet', 'UNC_glitch_coin', 'BAS_jab', 'BAS_jab', 'BAS_penny', 'BAS_jab', 'BAS_jab']

with sync_playwright() as pw:
    br = pw.chromium.launch()
    w, h = (844, 390) if TOUCH else (1280, 720)
    ctx = br.new_context(viewport={'width': w, 'height': h}, has_touch=TOUCH, is_mobile=TOUCH, bypass_csp=True)
    s = S(ctx.new_page(), TOUCH, BASE, '/w/out/fx44', 'battle')
    s.boot()
    mode = 'touch' if TOUCH else 'pc'
    s.js("const m = await import('/src/client/explain/schedule.js'); const tf = __ua.tf();"
         " for (const id of ['firstBattle', 'secondBattle']) { tf.ctx.state.patchSettings(m.hintSeenPatch(tf.ctx.state.settings, id)); }")
    s.js(f"await __ua.newRun({{pouch: {POUCH!r}}}); await __ua.node('combat', {{keep: true}}); await __ua.sleep(2500);")
    for _ in range(20):
        if s.page.evaluate("() => window.__tf.c1 ? window.__tf.c1.rects().hand.length : 0"):
            break
        time.sleep(0.5)
    s.page.evaluate("() => window.__tf.c1.skip()")
    time.sleep(0.8)
    r = s.page.evaluate("() => window.__tf.c1.rects()")
    hand = r['hand']
    print('hand', len(hand))
    s.shot(f'{PREFIX}_battle_{mode}_hand')
    for i, hh in enumerate(hand[:4]):
        s.move(320, 8, 0.2)
        if TOUCH:
            s.tap(hh['cx'], hh['cy'], 0.5)
        else:
            s.move(hh['cx'], hh['cy'], 0.7)
        s.shot(f'{PREFIX}_battle_{mode}_basic{i}')
        if not TOUCH:
            s.shift_move(hh['cx'], hh['cy'], 0.7)
            s.shot(f'{PREFIX}_battle_{mode}_detail{i}')
            s.shift_up()
    print('errors', s.errs[:3])
    br.close()
