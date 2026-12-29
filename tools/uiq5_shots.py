"""UIQ5 캡처: 글꼴 모드(FM=pixel|clean)·툴팁 크기(TIPSIZE)별로 같은 장면을 찍는다 → out/uiq5/shots/<fm>_<모드>_<장면>.png
usage: FM=clean docker run --rm --network host -e FM -v $PWD:/w -w /w lunch-pw:1 python3 tools/uiq5_shots.py [BASE] [pc|touch] [장면,...]
(docker 직접 호출이 막힌 환경에서는 tools/uiq5_run.sh 가 감싼다) tools/uiq5_sbs.py 가 나란히 합친다."""
import os
import sys
import time

sys.path.insert(0, '/w/tools')
import fx34_lib as L
from fx34_lib import session, open_battle

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://127.0.0.1:8343')
MODE = next((a for a in sys.argv[1:] if a in ('pc', 'touch')), 'pc')
ONLY = set((next((a for a in sys.argv[1:] if not a.startswith('http') and a not in ('pc', 'touch')), '')).split(',')) - {''}
FM = os.environ.get('FM', 'pixel')
OUT = '/w/out/uiq5/shots'
os.makedirs(OUT, exist_ok=True)


def snap(s, name):
    s.page.screenshot(path=f'{OUT}/{FM}_{MODE}_{name}.png')
    print('shot', FM, MODE, name, flush=True)


def hover(s, x, y, shift=False, wait=0.9):
    if MODE == 'touch':
        if shift:
            px, py = s.pt(x, y)
            c = s.cdp()
            c.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': px, 'y': py}]})
            time.sleep(0.9)
        else:
            s.tap(x, y, wait)
    elif shift:
        s.shift_move(x, y, wait)
    else:
        s.move(x, y, wait)


def release(s):
    if MODE == 'touch':
        try:
            s.cdp().send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
        except Exception:
            pass
        s.tap(320, 20, 0.3)
    else:
        s.shift_up()
        s.move(320, 8, 0.4)


def battle(s):
    open_battle(s, 3)
    r = s.page.evaluate("() => window.__tf.c1.rects()")
    t = r['table'][0]
    hover(s, t['x'] + 16, t['y'] + 16)
    snap(s, 'coin_basic')
    release(s)
    hover(s, t['x'] + 16, t['y'] + 16, shift=True)
    snap(s, 'coin_detail')
    release(s)
    kinds = {}
    for h in r.get('hot', []):
        kinds.setdefault(h['kind'], h)
    for k in ('gauge', 'intent', 'status'):
        h = kinds.get(k)
        if h and h['w'] > 0:
            hover(s, h['x'] + h['w'] / 2, h['y'] + h['h'] / 2, shift=(k == 'gauge'))
            snap(s, f'hot_{k}')
            release(s)


def shop(s):
    s.js("await __ua.node('shop', {gold: 400});")
    time.sleep(0.6)
    tg = s.page.evaluate("() => window.__tf.tipTargets()")
    tg = [t for t in tg if t['key'] == 'shopcoin3'] or tg
    if not tg:
        print('no target shop')
        return
    t = tg[0]
    hover(s, t['x'] + (t['w'] >> 1), t['y'] + (t['h'] >> 1), shift=True)
    snap(s, 'shop_detail')
    release(s)


def codex(s):
    s.page.evaluate("""() => { const t = window.__tf; const ids = (t.ctx.viewContent || t.ctx.content).listCoins().map(c => c.id); t.ctx.state.codex({ coins: ids }); }""")
    s.page.evaluate("() => window.__tf.scenes.go('codex')")
    time.sleep(0.9)
    tg = s.page.evaluate("() => window.__tf.tipTargets()")
    if tg:
        t = tg[min(2, len(tg) - 1)]
        hover(s, t['x'] + (t['w'] >> 1), t['y'] + (t['h'] >> 1), shift=True)
    snap(s, 'codex_coin')
    release(s)


def event(s):
    s.js("await __ua.event('EV_coin_well', null);")
    time.sleep(0.8)
    snap(s, 'event')


def settings(s):
    s.js("__ua.tf().scenes.push('settings', {}); await __ua.sleep(600);")
    snap(s, 'settings')


def go(s):
    s.page.evaluate(f"() => window.__tf.state.patchSettings({{ fontMode: '{FM}' }})")
    time.sleep(1.2)
    for fn in (battle, shop, codex, event, settings):
        if ONLY and fn.__name__ not in ONLY:
            continue
        try:
            fn(s)
        except Exception as e:  # 한 장면이 실패해도 나머지는 찍는다
            print('ERR', fn.__name__, e, flush=True)
    print('fontMode', s.page.evaluate("() => window.__tf.state.settings.fontMode"))


session(go, BASE, 'uiq5', MODE)
