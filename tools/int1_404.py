"""INT1: 404 응답 URL 수집. 사용: python3 tools/int1_404.py BASE [쿼리]"""
import sys, time
from playwright.sync_api import sync_playwright

BASE = sys.argv[1]
QS = sys.argv[2] if len(sys.argv) > 2 else 'debug=1'
with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 1280, 'height': 720}, bypass_csp=True)
    pg = ctx.new_page()
    bad = []
    pg.on('response', lambda r: bad.append((r.status, r.url)) if r.status >= 400 else None)
    pg.goto(f'{BASE}/?{QS}')
    pg.wait_for_function('() => window.__tfReady === true', timeout=25000)
    time.sleep(3)
    for s in (pg.evaluate('() => window.__tf && Object.keys(window.__tf).slice(0,5)') or []):
        pass
    print('bad', bad)
    b.close()
