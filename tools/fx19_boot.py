import sys
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page()
    pg.on('console', lambda m: print('console', m.type, m.text[:300]))
    pg.on('pageerror', lambda e: print('pageerror', str(e)[:300]))
    pg.on('requestfailed', lambda r: print('reqfail', r.url))
    pg.on('response', lambda r: print('http', r.status, r.url) if r.status >= 400 else None)
    pg.goto(sys.argv[1])
    pg.wait_for_timeout(6000)
    print('ready', pg.evaluate('() => window.__tfReady'))
    b.close()
