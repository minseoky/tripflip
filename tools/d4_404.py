"""404 URL 확인: docker run ... python3 tools/d4_404.py"""
import time

from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_context(bypass_csp=True).new_page()
    bad = []
    pg.on('response', lambda r: bad.append(r.url) if r.status == 404 else None)
    pg.goto('http://127.0.0.1:8288/?debug=1&rules=2')
    pg.wait_for_function('() => window.__tfReady === true', timeout=30000)
    time.sleep(3)
    pg.evaluate("() => window.__tf.scenes.go('codex')")
    time.sleep(2)
    print(sorted(set(bad)))
