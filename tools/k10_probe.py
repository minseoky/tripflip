"""K10 임시 프로브: 전투에서 상태 1개를 적에게 붙이고 캡처(아이콘 위치 확인)."""
import os
import sys
import time
from playwright.sync_api import sync_playwright

os.environ['BASE'] = 'http://localhost:8242'
sys.path.insert(0, '/w/tools')
import k2_lib  # noqa: E402
from k2_lib import K2  # noqa: E402

k2_lib.OUT = '/w/out/k10'
with sync_playwright() as p:
    b = p.chromium.launch()
    page = b.new_context(viewport={'width': 1280, 'height': 720}, bypass_csp=True).new_page()
    k = K2(page)
    k.boot()
    k.start_battle('SP_glim', 7, 1, 'combat')
    time.sleep(0.8)
    rc = k.rects()
    print(rc['enemies'][0], rc.keys())
    page.evaluate("() => { const S = window.__tf.k2.S; S.disp.enemies[0].statuses = { strength: 1 }; }")
    time.sleep(0.4)
    k.shot('probe_status1')
    page.evaluate("() => { const S = window.__tf.k2.S; S.disp.enemies[0].statuses = { strength: 1, weak: 2, melt: 3 }; }")
    time.sleep(0.4)
    k.shot('probe_status3')
    b.close()
