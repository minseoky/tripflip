"""K0 화면 캡처(눈으로 확인용): 타이틀 → 로그인 → 게스트 → 허브 → 종족 선택 → 설정 → 크레딧.
사용: docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/shots_k0.py [뷰포트 WxH]"""
import os
import sys
import time
from playwright.sync_api import sync_playwright

BASE = os.environ.get('BASE', 'http://localhost:8231')
W, H = (int(v) for v in (sys.argv[1] if len(sys.argv) > 1 else '1280x720').split('x'))
TAG = f'{W}x{H}'
OUT = '/w/out/k0' if os.path.isdir('/w') else os.path.abspath('out/k0')
os.makedirs(OUT, exist_ok=True)

logs = []


def shot(page, name):
    page.screenshot(path=f'{OUT}/{name}_{TAG}.png')


def wait_scene(page, sid, timeout=8):
    t0 = time.time()
    while time.time() - t0 < timeout:
        if page.evaluate('() => window.__tf && window.__tf.scene()') == sid:
            return True
        time.sleep(0.1)
    return False


def click(page, label):
    ok = page.evaluate('(l) => window.__tf.click(l)', label)
    time.sleep(0.25)
    return ok


with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': W, 'height': H}, bypass_csp=True, device_scale_factor=1)
    page = ctx.new_page()
    page.on('console', lambda m: logs.append((m.type, m.text)) if m.type in ('error', 'warning') else None)
    page.on('response', lambda r: logs.append(('http', f'{r.status} {r.url}')) if r.status >= 400 else None)
    page.on('pageerror', lambda e: logs.append(('pageerror', str(e))))
    page.goto(f'{BASE}/?debug=1&rules=1')
    time.sleep(0.6)
    shot(page, '01_boot')
    page.wait_for_function('() => window.__tfReady === true', timeout=20000)
    time.sleep(1.5)
    shot(page, '02_title')
    page.evaluate("() => { const e = window.__tf.scenes.current(); e.scene.forceLogoGlitch(600); }")
    time.sleep(0.15)
    shot(page, '02b_title_glitch')
    page.evaluate("() => { window.__tf.scenes.current().scene.forceLogoGlitch(0); }")
    click(page, '시작하기')
    wait_scene(page, 'login')
    time.sleep(0.5)
    shot(page, '03_login')
    page.click('text=게스트로 시작')
    wait_scene(page, 'hub')
    time.sleep(1.2)
    shot(page, '04_hub')
    click(page, '새 런')
    wait_scene(page, 'speciesSelect')
    time.sleep(1.0)
    shot(page, '05_species')
    # 코인 툴팁(길게 hover)
    v = page.evaluate("() => { const r = document.getElementById('game').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }")
    px = v[0] + (200 + 0.5) * v[2] / 640
    py = v[1] + (260 + 0.5) * v[3] / 360
    page.mouse.move(px, py)
    time.sleep(0.6)
    shot(page, '06_species_tip')
    click(page, '출발')
    wait_scene(page, 'runMap')
    time.sleep(0.6)
    shot(page, '10_stub')
    click(page, '허브로')
    wait_scene(page, 'hub')
    time.sleep(1.0)
    shot(page, '11_hub_continue')
    click(page, '설정')
    time.sleep(0.8)
    shot(page, '07_settings')
    click(page, '닫기')
    click(page, '도감')
    time.sleep(0.4)
    shot(page, '08_codex_stub')
    click(page, '허브로')
    time.sleep(0.4)
    page.evaluate("() => window.__tf.scenes.push('credits')")
    time.sleep(7.0)
    shot(page, '09_credits')
    print('scene', page.evaluate('() => window.__tf.scene()'))
    b.close()

print('console issues:', len(logs))
for l in logs:
    print(l)
