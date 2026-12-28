"""FX36 캡처: 툴팁 글자 크기별(TIPSIZE=legacy|normal|large) 같은 장면을 찍는다. before = legacy(FX36 이전 크기), after = normal·large.
usage: TIPSIZE=normal docker run --rm --network host -e TIPSIZE -v $PWD:/w -w /w lunch-pw:1 python3 tools/fx36_shots.py [BASE] [pc|touch]
결과: out/fx36/shots/<크기>_<모드>_<장면>.png (tools/fx36_sbs.py 가 나란히 합친다)"""
import os
import sys
import time

sys.path.insert(0, '/w/tools')
import fx34_lib as L
from fx34_lib import session, open_battle

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://127.0.0.1:8312')
MODE = next((a for a in sys.argv[1:] if a in ('pc', 'touch')), 'pc')
LV = os.environ.get('TIPSIZE', 'normal')
OUT = '/w/out/fx36/shots'
os.makedirs(OUT, exist_ok=True)


def snap(s, name):
    s.page.screenshot(path=f'{OUT}/{LV}_{MODE}_{name}.png')
    print('shot', LV, MODE, name, flush=True)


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
    for k in ('intent', 'status', 'relic', 'gauge', 'hp'):
        h = kinds.get(k)
        if h and h['w'] > 0:
            hover(s, h['x'] + h['w'] / 2, h['y'] + h['h'] / 2)
            snap(s, f'hot_{k}')
            release(s)
    hd = r['hand'][0]
    hover(s, hd['cx'], hd['cy'], shift=True)
    snap(s, 'hand_detail')
    release(s)


SCREENS = [
    ('shop', "await __ua.node('shop', {gold: 400});", 'shopcoin3'),
    ('reward', "await __ua.node('combat', {}); __ua.tf().autoWin(); await __ua.sleep(900);"
               "__ua.tf().ctx.state.run.reward.coins = ['BAS_jab', 'UNC_venom_pin', 'UNC_triple_threat']; __ua.tf().scenes.go('reward'); await __ua.sleep(900);", None),
    ('upgrade', "await __ua.node('rest', {});", None),
]


def screens(s):
    for name, setup, key in SCREENS:
        s.js(setup)
        time.sleep(0.6)
        if name == 'upgrade':
            s.wclick('강화', 0.8)
        tg = s.page.evaluate("() => window.__tf.tipTargets()")
        if key:
            tg = [t for t in tg if t['key'] == key] or tg
        if not tg:
            print('no target', name)
            continue
        t = tg[min(len(tg) - 1, 1)] if not key else tg[0]
        hover(s, t['x'] + (t['w'] >> 1), t['y'] + (t['h'] >> 1))
        snap(s, f'{name}_basic')
        release(s)
        hover(s, t['x'] + (t['w'] >> 1), t['y'] + (t['h'] >> 1), shift=True)
        snap(s, f'{name}_detail')
        release(s)


def settings(s):
    s.js("__ua.tf().scenes.push('settings', {}); await __ua.sleep(600);")
    snap(s, 'settings')


def go(s):
    for fn in (battle, screens, settings):
        try:
            fn(s)
        except Exception as e:  # 한 장면이 실패해도 나머지는 찍는다
            print('ERR', fn.__name__, e, flush=True)


session(go, BASE, 'fx36', MODE)
