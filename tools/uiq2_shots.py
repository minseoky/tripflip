"""UIQ2 전/후 캡처(막 팔레트·배경·프레임). out/uiq2/<TAG>_<화면>_<WxH>.png
usage: docker run --rm --network host -v /home/agent/work/tripflip:/w -w /w lunch-pw:1 python3 tools/uiq2_shots.py http://127.0.0.1:8341 pc after [only,names]
섹션: hub maps acts elites bosses rest   (uiq0_shots.py 의 시작·지도 스크립트를 그대로 쓴다)
"""
import os
import sys
import time
import traceback

sys.path.insert(0, '/w/tools' if os.path.isdir('/w') else 'tools')
from playwright.sync_api import sync_playwright  # noqa: E402
from fx41_lib import S, ROOT  # noqa: E402
import c1_lib as L  # noqa: E402

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://127.0.0.1:8341')
MODE = next((a for a in sys.argv[1:] if a in ('pc', 'touch')), 'pc')
TAG = next((a for a in sys.argv[1:] if a in ('before', 'after', 'loop1', 'loop2', 'loop3')), 'after')
ONLY = set((next((a for a in sys.argv[1:] if not a.startswith('http') and a not in ('pc', 'touch', 'before', 'after', 'loop1', 'loop2', 'loop3')), '')).split(',')) - {''}
OUT = f'{ROOT}/out/uiq2'
os.makedirs(OUT, exist_ok=True)
RES = '1280x720' if MODE == 'pc' else '844x390'

# uiq0_shots.py 의 START/MAP_JS 를 읽어 온다(모듈이 import 즉시 실행되므로 소스에서 문자열만 뽑는다)
SRC = open(f'{ROOT}/tools/uiq0_shots.py', encoding='utf-8').read()


def grab(name):
    i = SRC.index(name + ' = """') + len(name) + 6
    return SRC[i:SRC.index('"""', i)]


START = grab('START')
MAP_JS = grab('MAP_JS')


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
            path = f'{OUT}/{TAG}_{name}_{RES}.png'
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

        def start(act=1, kind='combat', row=2, seed=7):
            js("() => { if (window.__tf.c1) { try { window.__tf.c1.thaw(); } catch (e) {} delete window.__tf.c1; } }")
            r = js(START, {'act': act, 'kind': kind, 'row': row, 'seed': seed, 'hp': None, 'pouch': None, 'species': None})
            t0 = time.time()
            while time.time() - t0 < 15 and not js("() => !!(window.__tf.c1 && window.__tf.c1.S)"):
                time.sleep(0.05)
            return r

        def settle():
            js("() => { const c = window.__tf.c1; c.skip(); }")
            c.wait_ready(20)
            time.sleep(0.4)

        def hub():
            js("() => window.__tf.scenes.go('hub')")
            shot('hub_idle', 1.0)

        def maps():
            for act, steps in ((1, 4), (2, 3), (3, 5), (4, 2)):
                js(MAP_JS, {'act': act, 'steps': steps})
                time.sleep(1.0)
                s.click(320, 40, 1.0)
                time.sleep(0.6)
                shot(f'map_act{act}_s{steps}', 0.3)

        def acts():
            for act, row in ((1, 2), (1, 6), (2, 2), (2, 6), (3, 2), (3, 6)):
                r = start(act=act, kind='combat', row=row)
                if not r.get('ok'):
                    print('skip', act, row, r, flush=True)
                    continue
                settle()
                shot(f'battle_a{act}_normal_r{row}_heat0')

        def elites():
            for act in (1, 2, 3):
                r = start(act=act, kind='elite', row=4)
                if not r.get('ok'):
                    print('skip elite', act, r, flush=True)
                    continue
                settle()
                shot(f'battle_a{act}_elite_heat0')

        def bosses():
            for act in (1, 2, 3, 4):
                r = start(act=act, kind='boss', row=8)
                if not r.get('ok'):
                    print('skip boss', act, r, flush=True)
                    continue
                settle()
                shot(f'battle_a{act}_boss_heat0')

        def rest():
            s.js("await __ua.node('rest', {hp: 40}); await __ua.sleep(900);")
            shot('rest_idle', 0.5)

        def hubbg():
            """bg_hub 를 오프스크린 캔버스에 그려 런타임 로딩(far·mid·루프 시트)을 확인한다. 허브 장면 자체는 UIQ4 가 bg_hub 로 바꾼다."""
            import base64
            for bid in ('bg_hub', 'bg_title'):
                data = js("""async (bid) => {
                  const sp = await import('/src/client/gfx/sprites.js');
                  const cv = document.createElement('canvas'); cv.width = 640; cv.height = 360;
                  const g = cv.getContext('2d'); g.imageSmoothingEnabled = false;
                  const ctx = window.__tf.ctx;
                  const need = ctx.manifest.assets.filter((a) => a.id.startsWith(bid));
                  await new Promise((r) => { ctx.assets.load((a) => a.id.startsWith(bid), { priority: 9 }); setTimeout(r, 2500); });
                  sp.drawBackground(g, bid, { bg_glow: 40 }, { reduceFx: false, dim: 0.35 });
                  return cv.toDataURL('image/png');
                }""", bid)
                open(f'{OUT}/{TAG}_{bid}_dim35_640x360.png', 'wb').write(base64.b64decode(data.split(',')[1]))
                print('shot', bid, flush=True)

        section('hub', hub)
        section('hubbg', hubbg)
        section('maps', maps)
        section('acts', acts)
        section('elites', elites)
        section('bosses', bosses)
        section('rest', rest)
        print('errors', s.errs[:8], flush=True)
        br.close()


main()
