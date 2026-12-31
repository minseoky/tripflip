"""FX80b 캡처: 상점 서비스 패널(강화 사용 전/후, 제거 소진). usage: python3 tools/fx80_shots.py [BASE] [1280|1366|touch]
산출 out/fx80/fx80_<mode>_*.png"""
import os
import sys
import time
from playwright.sync_api import sync_playwright

sys.path.insert(0, '/w/tools')
from fx41_lib import S

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://localhost:8387')
MODE = next((a for a in sys.argv[1:] if not a.startswith('http')), '1280')
SIZES = {'1280': (1280, 720), '1366': (1366, 768), 'touch': (844, 390)}
ROOT = '/w' if os.path.isdir('/w') else os.path.abspath('.')


def svc(s):
    return {t['key']: t for t in s.page.evaluate("() => window.__tf.tipTargets().filter((t) => String(t.key).startsWith('svc'))")}


def at(s, t, hold=0.6):
    x, y = t['x'] + (t['w'] >> 1), t['y'] + (t['h'] >> 1)
    if s.touch:
        s.tap(x, y, hold)
    else:
        s.move(x, y, hold)


def go(s):
    s.js("await __ua.node('shop', {gold: 400}); await __ua.sleep(900);")
    tg = svc(s)
    print('svc targets', tg)
    keys = sorted(tg)
    up, rm = tg[keys[1]], tg[keys[0]]
    at(s, up)
    s.shot(f'fx80_{MODE}_upgrade_before')
    s.js("__ua.tf().ctx.state.run.shop.upgradeUsed = true; __ua.tf().scenes.go('shop'); await __ua.sleep(900);")
    at(s, rm)
    at(s, up)
    s.shot(f'fx80_{MODE}_upgrade_after')
    s.js("__ua.tf().ctx.state.run.shop.removeUsed = true; __ua.tf().scenes.go('shop'); await __ua.sleep(900);")
    at(s, up)
    at(s, rm)
    s.shot(f'fx80_{MODE}_remove_used')


with sync_playwright() as p:
    br = p.chromium.launch()
    touch = MODE == 'touch'
    vw, vh = SIZES[MODE]
    ctx = br.new_context(viewport={'width': vw, 'height': vh}, has_touch=touch, is_mobile=touch, bypass_csp=True)
    page = ctx.new_page()
    s = S(page, touch, BASE, f'{ROOT}/out/fx80', f'fx80_{MODE}')
    s.boot()
    go(s)
    print('errors', s.errs[:5])
    br.close()
