"""K2 디버그: 봇으로 한 전투를 돌리며 단계마다 시간·상태를 출력(느린 곳 찾기)."""
import os
import random
import sys
import time
from playwright.sync_api import sync_playwright
sys.path.insert(0, '/w/tools') if os.path.isdir('/w') else sys.path.insert(0, 'tools')
from k2_lib import K2  # noqa: E402
import k2_bot as bot  # noqa: E402

KEYS = ('tick', 'screen', 'resolving', 'busy', 'jobs', 'flights', 'canThrow', 'canAct', 'pending', 'trip', 'turn', 'hand', 'table', 'hp')

with sync_playwright() as p:
    b = p.chromium.launch()
    cx = b.new_context(viewport={'width': 1280, 'height': 720}, bypass_csp=True)
    page = cx.new_page()
    k = K2(page)
    k.boot()
    page.evaluate("() => window.__tf.state.patchSettings({ fastAnim: true, animSpeed: 2 })")
    k.start_battle('SP_glim', 12, 1, 'combat')
    rnd = random.Random(5)
    T0 = time.time()
    log = lambda m: print(f'[{time.time() - T0:6.1f}] {m}', flush=True)  # noqa: E731
    turns = 0
    while time.time() - T0 < 120 and turns < 12:
        s = k.state()
        if s['screen'] != 'battle':
            break
        log('turn start ' + str({x: s[x] for x in KEYS}))
        n = bot.play_turn(k, rnd, max_tosses=rnd.choice([2, 3, 4, 5]))
        s = k.state()
        log(f'tossed {n} ' + str({x: s[x] for x in KEYS}))
        bot.do_cashout(k)
        s = k.state()
        log('cashout clicked ' + str({x: s[x] for x in KEYS}))
        ok = bot.wait_resolved(k, skip_after=1.0)
        s = k.state()
        log(f'resolved={ok} ' + str({x: s[x] for x in KEYS}))
        turns += 1
    print('errors', k.errors[:5])
    b.close()
