"""FX13 디버그: 튜토리얼을 throw2 까지 진행한 뒤 상태를 덤프."""
import json
import json
import time
import sys

from k6_lib import K6, OUT
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    q = K6(p, 'pc')
    q.boot(guest=False, wait=1.2)
    q.click('시작하기')
    q.wait_scene('login')
    time.sleep(0.5)
    pg = q.page
    pg.click('role=tab[name="가입"]'); time.sleep(0.3)
    pg.fill('#f-nick', 'fxd%d' % (int(time.time()) % 100000)); pg.fill('#f-pw', 'correct-horse-9')
    if not pg.is_checked('#f-age'): pg.click('#f-age')
    pg.click('button[type=submit]'); time.sleep(1.4); pg.click('#f-ok'); pg.click('text=계속')
    q.wait_scene('hub', 8)
    q.page.evaluate("() => window.__tf.state.patchSettings({ bgm: 0, sfx: 0 })")
    time.sleep(0.6)
    q.click('네')
    time.sleep(2.5)
    seen = q.run_tutorial(shots=False, max_loops=250)
    print(seen, flush=True)
    for i in range(1):
        time.sleep(1.5)
        print(json.dumps(q.tut(), ensure_ascii=False), flush=True)
        print(q.page.evaluate("() => { const b = window.__tf.state.run && window.__tf.state.run.battle; return b ? {phase:b.phase, table:b.table.map(c=>c.id+':'+(c.face||'')), bust:b.bust, turn:b.turn, outcome:b.outcome, hp:b.player&&b.player.hp} : null }"), flush=True)
    print('RECTS', json.dumps(q.rects()['hand']), flush=True)
    q.page.screenshot(path=f'{OUT}/fx13_dbg.png')
