"""UIQ6 인게임 캡처: 전투에 상태 8종을 붙여 플레이어·적 발밑 상태 줄을 찍는다.
usage: docker run --rm --network host -v /home/agent/work/tripflip:/w -w /w lunch-pw:1 python3 tools/uiq6_shot.py http://127.0.0.1:8344 pc|touch <접두사>
"""
import os
import sys
import time

sys.path.insert(0, '/w/tools' if os.path.isdir('/w') else 'tools')
from playwright.sync_api import sync_playwright  # noqa: E402
from fx41_lib import S, ROOT  # noqa: E402

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://127.0.0.1:8344')
MODE = next((a for a in sys.argv[1:] if a in ('pc', 'touch')), 'pc')
PRE = next((a for a in sys.argv[1:] if a in ('before', 'after')), 'after')
OUT = f'{ROOT}/out/uiq6'
RES = '1280x720' if MODE == 'pc' else '844x390'
JS = open(f'{ROOT}/tools/uiq6_start.js').read()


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
        print(page.evaluate(JS), flush=True)
        time.sleep(4)
        page.evaluate("() => { const c = window.__tf.c1; if (c) c.skip(); }")
        time.sleep(1.5)
        path = f'{OUT}/{PRE}_battle_status_{RES}.png'
        page.screenshot(path=path)
        print('shot', path, 'errors', s.errs[:5], flush=True)
        br.close()


main()
