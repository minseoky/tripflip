"""RULE1 캡처: 전투에서 열기를 올리고 게이지 툴팁(PC 호버·터치 길게 누르기)과 정산 뒤 열기 표시를 찍는다.
사용: docker run --rm --network host -v /home/agent/work/tripflip:/w -w /w lunch-pw:1 python3 tools/rule1_cap.py [BASE] [--probe]
결과: out/rule1/*.png"""
import json
import os
import sys
from playwright.sync_api import sync_playwright

ARGS = [a for a in sys.argv[1:] if not a.startswith('--')]
BASE = ARGS[0] if ARGS else 'http://127.0.0.1:8300'
PROBE = '--probe' in sys.argv
ACT = int(sys.argv[sys.argv.index('--act') + 1]) if '--act' in sys.argv else 1  # 막이 높을수록 적 체력이 커서 정산 뒤에도 전투가 이어진다
SUF = f'_act{ACT}' if ACT > 1 else ''
ROOT = '/w' if os.path.isdir('/w') else os.path.abspath('.')
OUT = f'{ROOT}/out/rule1'
os.makedirs(OUT, exist_ok=True)
PAGE_JS = open(f'{ROOT}/tools/ui_audit_page.js').read()

VPS = [('pc', 1280, 720, False), ('land', 844, 390, True)]


def boot(b, w, h, touch):
    args = dict(viewport={'width': w, 'height': h}, bypass_csp=True, device_scale_factor=1)
    if touch:
        args.update(has_touch=True, is_mobile=True)
    ctx = b.new_context(**args)
    ctx.add_init_script('window.__tfTutorial = true;')
    page = ctx.new_page()
    page.goto(f'{BASE}/?debug=1', wait_until='load')
    page.wait_for_function('window.__tf && window.__tf.ctx', timeout=20000)
    page.on('console', lambda m: print('console', m.type, m.text[:200]) if m.type in ('error', 'warning') else None)
    page.on('pageerror', lambda e: print('pageerror', str(e)[:300]))
    page.evaluate(PAGE_JS)
    page.evaluate('window.__ua.rules = 2')
    page.evaluate('window.__tf.state.settings.tutorialHints = false')
    page.wait_for_timeout(500)
    return page


def to_page(page, lx, ly):
    r = page.evaluate('window.__ua.canvasRect()')
    return r['x'] + lx * r['w'] / 640, r['y'] + ly * r['h'] / 360


def widgets(page):
    return page.evaluate('window.__tf.widgets()')


def main():
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required'])
        for tag, w, h, touch in VPS:
            page = boot(b, w, h, touch)
            page.evaluate("(act) => window.__ua.node('combat', { gold: 200, act })", ACT)
            page.wait_for_timeout(4000)
            ws = widgets(page)
            if PROBE:
                print(tag, json.dumps([(x['type'], x['label'], x['x'], x['y'], x['w'], x['h']) for x in ws], ensure_ascii=False))
                page.screenshot(path=f'{OUT}/{tag}{SUF}_probe.png')
            # 손 코인을 끌어 올려 던진다(열기 올리기)
            for i in (0, 1, 3, 4, 2):
                x0, y0 = to_page(page, 225 + 40 * i, 312)
                page.mouse.move(x0, y0)
                page.mouse.down()
                page.mouse.move(x0, y0 - 150, steps=8)
                page.mouse.up()
                page.wait_for_timeout(2200)
            page.screenshot(path=f'{OUT}/{tag}{SUF}_heat.png')
            # 게이지 호버/길게 누르기: 게이지는 좌측(논리 x≈2..64, y≈36..165)
            gx, gy = to_page(page, 20, 90)
            if touch:
                page.mouse.move(gx, gy)  # 터치 길게 누르기(ptd.py longpress 와 같은 방식)
                page.mouse.down()
                page.wait_for_timeout(900)
                page.screenshot(path=f'{OUT}/{tag}{SUF}_gauge_tip.png')
                page.mouse.up()
            else:
                page.mouse.move(gx, gy)
                page.wait_for_timeout(700)
                page.screenshot(path=f'{OUT}/{tag}{SUF}_gauge_tip.png')
            page.mouse.move(w // 2, 5)
            # 정산 버튼(논리 592,317)
            cx, cy = to_page(page, 592, 317)
            page.mouse.click(cx, cy)
            for k in range(10):  # 정산 뒤 0.4초 간격으로 10장 — 턴 시작의 「← 잔열 N → M」 말풍선이 찍히는 프레임을 고른다
                page.wait_for_timeout(450)
                page.screenshot(path=f'{OUT}/{tag}{SUF}_t{k}.png')
            page.context.close()
        b.close()


main()
