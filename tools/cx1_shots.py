"""CX1 이벤트 도감 캡처. out/cx1/<화면>_<WxH>.png
usage: docker run --rm --network host -v /home/agent/work/tripflip:/w -w /w lunch-pw:1 python3 tools/cx1_shots.py http://127.0.0.1:8332 pc|touch
"""
import os
import sys
import time
import traceback

sys.path.insert(0, '/w/tools' if os.path.isdir('/w') else 'tools')
from playwright.sync_api import sync_playwright  # noqa: E402
from fx41_lib import S, ROOT  # noqa: E402

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://127.0.0.1:8332')
MODE = next((a for a in sys.argv[1:] if a in ('pc', 'touch')), 'pc')
OUT = f'{ROOT}/out/cx1'
os.makedirs(OUT, exist_ok=True)
RES = '1280x720' if MODE == 'pc' else '844x390'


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
        js = page.evaluate
        js("() => window.__tf.state.patchSettings({ tutorialHints: false, tutorialDone: true, reduceFx: false, animSpeed: 1 })")

        def shot(name, wait=0.4):
            time.sleep(wait)
            path = f'{OUT}/{name}_{RES}.png'
            page.screenshot(path=path)
            print('shot', path, flush=True)

        try:
            js("() => window.__tf.scenes.go('codex')")
            time.sleep(0.6)
            s.click(297, 49)
            shot('empty')
            js("() => window.__tf.scenes.pop()")
            js("() => window.__tf.state.codex({ events: ['EV_coin_well', 'EV_street_flipper', 'EV_curse_shrine', 'EV_debt_octopus'], evPick: { EV_coin_well: 1, EV_street_flipper: 0, EV_curse_shrine: 0 } })")
            js("() => window.__tf.scenes.go('codex')")
            time.sleep(0.8)
            s.click(297, 49)
            shot('list', 1.0)
            # 둘째 항목 선택(목록 첫 행 아래)
            s.click(60, 92 + 44 + 20)
            shot('second', 0.5)
            s.click(60, 92 + 44 * 3 + 20)
            shot('no_pick', 0.5)
        except Exception:
            traceback.print_exc()
        br.close()


main()
