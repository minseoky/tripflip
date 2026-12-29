"""BUST1 캡처: 유물 보상 화면(새 3종)·도감 유물 탭. out/bust1/<화면>_<WxH>.png
usage: docker run --rm --network host -v /home/agent/work/tripflip:/w -w /w lunch-pw:1 python3 tools/bust1_shots.py http://127.0.0.1:8334 pc|touch
"""
import os
import sys
import time
import traceback

sys.path.insert(0, '/w/tools' if os.path.isdir('/w') else 'tools')
from playwright.sync_api import sync_playwright  # noqa: E402
from fx41_lib import S, ROOT  # noqa: E402

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://127.0.0.1:8334')
MODE = next((a for a in sys.argv[1:] if a in ('pc', 'touch')), 'pc')
OUT = f'{ROOT}/out/bust1'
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

        def shot(name, wait=0.5):
            time.sleep(wait)
            path = f'{OUT}/{name}_{RES}.png'
            page.screenshot(path=path)
            print('shot', path, flush=True)

        try:
            try:
                s.js("await __ua.node('elite', {act: 1}); __ua.tf().autoWin(); await __ua.sleep(3500);"
                     "__ua.tf().ctx.state.run.reward.relics = ['REL_insurance', 'REL_time_loop', 'REL_curse_bond'];"
                     "__ua.tf().scenes.go('reward'); await __ua.sleep(900);")
                shot('reward_relics', 1.0)
                js("() => window.__tf.scenes.pop()")
            except Exception:
                print('reward 화면 상태 설정 실패 — 도감만 캡처')
            js("() => window.__tf.state.codex({ relics: ['REL_insurance', 'REL_time_loop', 'REL_curse_bond', 'REL_bust_battery'] })")
            js("() => window.__tf.scenes.go('codex')")
            time.sleep(0.8)
            s.click(85, 49)
            shot('codex_relics', 1.0)
            s.click(283, 112)
            shot('codex_relic_pick', 0.6)
        except Exception:
            traceback.print_exc()
        br.close()


main()
