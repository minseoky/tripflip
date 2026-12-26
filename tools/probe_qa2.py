"""probe: 전투 중 설정 push → 닫기."""
import os
import sys
import time
from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(__file__))
from qa2_lib import Q  # noqa: E402
from k2_lib import K2  # noqa: E402

with sync_playwright() as p:
    q = Q(p, 'pc')
    q.boot(wait=1.5)
    q.quiet()
    q.inject('combat', act=1, wait=0.5)
    k = K2(q.page)
    k.wait_ready(25)
    q.page.keyboard.press('Escape')
    time.sleep(0.5)
    print(q.page.evaluate("() => window.__tf.widgets().map(w => w.label)"))
    q.page.evaluate("() => window.__tf.click('설정')")
    q.wait_scene('settings', 4)
    print(q.scene(), q.stack())
    ws = q.page.evaluate("() => window.__tf.widgets().filter(w => w.label === '닫기')")
    print(ws)
    print(q.page.evaluate("() => window.__tf.click('닫기')"))
    time.sleep(0.8)
    print(q.scene(), q.stack())
    q.shot('probe_settings')
    print(q.errors[:3])
