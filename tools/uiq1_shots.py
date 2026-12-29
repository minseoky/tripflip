"""UIQ1 전투 HUD 전/후 캡처. out/uiq1/<prefix>_battle_<장면>_<WxH>.png
usage: docker run --rm --network host -v /home/agent/work/tripflip:/w -w /w lunch-pw:1 python3 tools/uiq1_shots.py http://127.0.0.1:8345 pc|touch before|after|iterN [heat,settle,bust,boss,multi]
"""
import os
import sys
import time
import traceback

sys.path.insert(0, '/w/tools' if os.path.isdir('/w') else 'tools')
from playwright.sync_api import sync_playwright  # noqa: E402
from fx41_lib import S, ROOT  # noqa: E402
import c1_lib as L  # noqa: E402

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://127.0.0.1:8345')
MODE = next((a for a in sys.argv[1:] if a in ('pc', 'touch')), 'pc')
PREFIX = next((a for a in sys.argv[1:] if a in ('before', 'after') or a.startswith('iter')), 'after')
ONLY = set((next((a for a in sys.argv[1:] if not a.startswith('http') and a not in ('pc', 'touch') and a != PREFIX), '')).split(',')) - {''}
OUT = f'{ROOT}/out/uiq1'
os.makedirs(OUT, exist_ok=True)
RES = '1280x720' if MODE == 'pc' else '844x390'
START = open(f'{ROOT}/tools/uiq1_start.js').read()


def want(k):
    return not ONLY or k in ONLY


def main():
    touch = MODE == 'touch'
    with sync_playwright() as p:
        br = p.chromium.launch()
        vw, vh = (844, 390) if touch else (1280, 720)
        ctx = br.new_context(viewport={'width': vw, 'height': vh}, has_touch=touch, is_mobile=touch, bypass_csp=True)
        ctx.add_init_script('window.__tfStory = true')
        page = ctx.new_page()
        s = S(page, touch, BASE, OUT, MODE)
        s.boot()
        page.evaluate("() => window.__tf.state.patchSettings({ tutorialHints: false, tutorialDone: true, reduceFx: false, animSpeed: 1 })")
        c = L.C1(page)
        js = page.evaluate

        def shot(name, wait=0.3):
            time.sleep(wait)
            path = f'{OUT}/{PREFIX}_battle_{name}_{RES}.png'
            page.screenshot(path=path)
            print('shot', path, flush=True)

        def section(name, fn):
            if not want(name):
                return
            try:
                fn()
            except Exception:
                print('SECTION FAIL', name, flush=True)
                traceback.print_exc()
                try:
                    js("() => { const c = window.__tf.c1; if (c) { try { c.thaw(); } catch (e) {} } }")
                except Exception:
                    pass

        def start(act=1, kind='combat', row=2, seed=7, hp=None):
            js("() => { if (window.__tf.c1) { try { window.__tf.c1.thaw(); } catch (e) {} delete window.__tf.c1; } }")
            r = js(START, {'act': act, 'kind': kind, 'row': row, 'seed': seed, 'hp': hp, 'pouch': None, 'species': None})
            t0 = time.time()
            while time.time() - t0 < 15 and not js("() => !!(window.__tf.c1 && window.__tf.c1.S)"):
                time.sleep(0.05)
            return r

        def settle():
            js("() => { const c = window.__tf.c1; c.skip(); }")
            c.wait_ready(20)
            time.sleep(0.4)

        def step(n):
            js("(n) => { const c = window.__tf.c1; c.freeze(); c.step(n); }", n)

        def thaw():
            js("() => { const c = window.__tf.c1; if (c) c.thaw(); }")

        def place(n=2, faces=('H', 'H')):
            for i in range(n):
                hand = c.rects()['hand']
                if not hand:
                    break
                h = hand[0]
                js("(o) => window.__tf.c1.force(o)", {'face': faces[i % len(faces)], 'bust': False, 'inst': h['inst']})
                js("(inst) => window.__tf.c1.throwCoin(inst, {})", h['inst'])
                c.wait_idle(30)
                time.sleep(0.2)

        def heat_to(h):
            js("(h) => window.__tf.c1.setHeat(h)", h)
            js("() => window.__tf.c1.S.refreshPreview()")
            time.sleep(0.45)

        def heat():
            start(act=1, kind='combat', row=2)
            settle()
            shot('heat0')
            place(2)
            heat_to(4)
            shot('heat4')
            hand = c.rects()['hand']
            if hand:
                js("(i) => { window.__tf.c1.S.sel = i; }", hand[0]['inst'])
                time.sleep(0.4)
                shot('heat4_sel')
                js("() => { window.__tf.c1.S.sel = null; }")
            if not touch:
                s.move(250, 126, 0.7)
                shot('heat4_gaugehover')
                s.move(5, 5, 0.2)
            heat_to(8)
            shot('heat8')
            heat_to(10)
            shot('heat10')

        def settle_sec():
            start(act=1, kind='combat', row=2)
            settle()
            place(2)
            heat_to(8)
            js("() => window.__tf.c1.S.cashout()")
            step(28)
            shot('settle_t28')
            step(30)
            shot('settle_t58')
            thaw()
            c.wait_idle(40)

        def bust():
            start(act=1, kind='combat', row=2)
            settle()
            place(2)
            heat_to(6)
            hand = c.rects()['hand']
            js("(o) => window.__tf.c1.force(o)", {'face': 'H', 'bust': True, 'inst': hand[0]['inst']})
            js("(inst) => window.__tf.c1.throwCoin(inst, {})", hand[0]['inst'])
            land = js("() => { const f = [...window.__tf.c1.S.flights.values()][0]; return f ? f.land : 30; }")
            step(land + 26)
            shot('bust_t26')
            step(80)
            shot('bust_after')
            thaw()
            c.wait_idle(40)

        def boss():
            for act in (1, 3):
                r = start(act=act, kind='boss', row=8)
                print('boss', act, r, flush=True)
                if not r.get('ok'):
                    continue
                thaw()
                settle()
                shot(f'boss_a{act}_heat0')
                place(2)
                heat_to(7)
                shot(f'boss_a{act}_heat7')

        def multi():
            start(act=2, kind='combat', row=2)
            settle()
            shot('a2_heat0')
            place(1)
            heat_to(5)
            shot('a2_heat5')

        section('heat', heat)
        section('settle', settle_sec)
        section('bust', bust)
        section('boss', boss)
        section('multi', multi)
        print('errors', s.errs[:8], flush=True)
        br.close()


main()
