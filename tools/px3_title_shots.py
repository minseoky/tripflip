"""PX3: 실제 클라이언트에서 타이틀을 시간차로 캡처(루프 재생 확인). out/px/game_title_<n>.png"""
import os
import time
from playwright.sync_api import sync_playwright

BASE = os.environ.get('BASE', 'http://localhost:8783')
OUT = '/w/out/px' if os.path.isdir('/w') else os.path.abspath('out/px')
os.makedirs(OUT, exist_ok=True)
with sync_playwright() as p:
    b = p.chromium.launch()
    page = b.new_context(viewport={'width': 1280, 'height': 720}, bypass_csp=True).new_page()
    errs = []
    page.on('pageerror', lambda e: errs.append(str(e)))
    page.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    page.goto(BASE + '/?debug=1&rules=1')
    page.wait_for_function('() => window.__tfReady === true', timeout=30000)
    time.sleep(2)
    for i, dt in enumerate((0, 1.7, 2.1)):
        time.sleep(dt)
        page.screenshot(path=f'{OUT}/game_title_{i}.png')
    print('errors:', errs)
    b.close()
