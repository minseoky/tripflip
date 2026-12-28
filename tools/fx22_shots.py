"""FX22 캡처: 손의 저주 칩·툴팁·클릭 안내·첫 토스 뒤 저주 연출을 out/fx22/*.png 로 남긴다.
usage: BASE=http://localhost:8285 python3 tools/fx22_shots.py [pc|touch]"""
import sys
import time
sys.path.insert(0, '/w/tools')
from playwright.sync_api import sync_playwright
import c1_lib as L

MODE = sys.argv[1] if len(sys.argv) > 1 else 'pc'
VP = {'width': 1280, 'height': 720} if MODE == 'pc' else {'width': 844, 'height': 390}
OUT = '/w/out/fx22'

with sync_playwright() as pw:
    b = pw.chromium.launch()
    kw = {'viewport': VP, 'bypass_csp': True}
    if MODE == 'touch':
        kw.update({'has_touch': True, 'is_mobile': True, 'device_scale_factor': 2})
    ctx = b.new_context(**kw)
    page = ctx.new_page()
    c = L.C1(page)
    c.boot(rules=True)
    r = c.start_battle(seed=7, pouch=['CUR_mimic_mold', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_shell'])
    print('start', r)
    c.wait_idle()
    time.sleep(1.0)
    st = c.state()
    print('state', st['hand'], st['table'])
    page.screenshot(path=f'{OUT}/{MODE}_0_hand.png')
    rc = c.rects()
    cur = next(h for h in rc['hand'] if h['id'] == 'CUR_mimic_mold')
    jab = next(h for h in rc['hand'] if h['id'] == 'BAS_jab')
    c.move(cur['cx'], cur['cy'])
    time.sleep(0.9)
    page.screenshot(path=f'{OUT}/{MODE}_1_hover.png')
    c.click(cur['cx'], cur['cy'])
    time.sleep(0.4)
    page.screenshot(path=f'{OUT}/{MODE}_2_click.png')
    print('sel after curse click', c.state()['sel'])
    c.move(320, 60)
    time.sleep(1.5)
    c.drag_up(jab['cx'], jab['cy'], dy=-90)
    for i in range(10):
        time.sleep(0.25)
        page.screenshot(path=f'{OUT}/{MODE}_3_toss{i}.png')
    c.wait_idle()
    time.sleep(0.6)
    page.screenshot(path=f'{OUT}/{MODE}_4_after.png')
    st = c.state()
    print('after', st['hand'], st['table'], st['heat'])
    print('errors', c.errors[:5])
    b.close()
