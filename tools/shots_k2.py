"""K2 화면 캡처: 전투 첫 화면·던지기 도중·정산 등을 찍어 out/k2/*.png 로 저장(눈으로 확인용).
사용: docker run --rm --network host -v /home/agent/work/tripflip:/w -w /w lunch-pw:1 python3 tools/shots_k2.py [species] [act] [kind]"""
import sys
import time
from playwright.sync_api import sync_playwright
sys.path.insert(0, '/w/tools') if __import__('os').path.isdir('/w') else sys.path.insert(0, 'tools')
from k2_lib import K2  # noqa: E402

species = sys.argv[1] if len(sys.argv) > 1 else 'SP_glim'
act = int(sys.argv[2]) if len(sys.argv) > 2 else 1
kind = sys.argv[3] if len(sys.argv) > 3 else 'combat'

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 1280, 'height': 720}, bypass_csp=True)
    page = ctx.new_page()
    k = K2(page)
    k.boot()
    r = k.start_battle(species, 7, act, kind)
    print('start', r)
    time.sleep(0.3)
    k.shot(f'first_{species}_{act}_{kind}')
    time.sleep(3.5)
    k.shot(f'idle_{species}_{act}_{kind}')
    s = k.state()
    print(s)
    rc = k.rects()
    print(rc['hand'])
    h = rc['hand'][0]
    k.drag_up(h['cx'], h['cy'], -80)
    time.sleep(0.5)
    k.shot(f'toss_a_{species}')
    time.sleep(0.5)
    k.shot(f'toss_b_{species}')
    time.sleep(1.5)
    k.shot(f'toss_c_{species}')
    print(k.state())
    print('errors', k.errors[:10])
    b.close()
