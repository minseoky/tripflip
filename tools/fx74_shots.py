"""FX74 캡처: 분홍 칩 쌓임 재화 아이콘 — 런 지도 HUD·전투 HUD·상점·보상 × PC 1280·1366·터치 844. 확대 크롭은 tools/fx74_zoom.py(호스트, PIL).
usage: docker run --rm --network host -v /home/agent/work/tripflip:/w -w /w lunch-pw:1 python3 tools/fx74_shots.py [BASE]
결과: out/fx74/<pc1280|pc1366|touch>_<map|battle|shop|reward>.png, *_zoom.png"""
import sys
import time
sys.path.insert(0, '/w/tools')
from playwright.sync_api import sync_playwright
from fx41_lib import S

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://localhost:8373')
OUT = '/w/out/fx74'



with sync_playwright() as pw:
    br = pw.chromium.launch()
    for mode, w, h, touch in [('pc1280', 1280, 720, False), ('pc1366', 1366, 768, False), ('touch', 844, 390, True)]:
        ctx = br.new_context(viewport={'width': w, 'height': h}, has_touch=touch, is_mobile=touch, bypass_csp=True)
        page = ctx.new_page()
        s = S(page, touch, BASE, OUT, 'x')
        s.boot()
        s.js("await __ua.newRun({act: 1}); __ua.tf().ctx.state.run.gold = 128; await __ua.sleep(800);")
        s.shot(f'{mode}_map')
        s.js("await __ua.node('shop', {keep: true}); __ua.tf().ctx.state.run.gold = 128; await __ua.sleep(900);")
        s.shot(f'{mode}_shop')
        s.js("await __ua.node('combat', {}); await __ua.sleep(1200);")
        s.shot(f'{mode}_battle')
        s.js("__ua.tf().autoWin(); await __ua.sleep(1200);")
        s.shot(f'{mode}_reward')
        ctx.close()
    br.close()
