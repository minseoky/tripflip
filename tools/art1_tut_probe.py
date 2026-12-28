"""첫 접속 → 허브 → '네'(튜토리얼 전투) 까지 걸리는 시간 측정(첫 전투 진입 지연 비교). BASE=... [GAP=초: ready 후 대기]"""
import sys
import time

from playwright.sync_api import sync_playwright

args = dict(a.split('=', 1) for a in sys.argv[1:] if '=' in a)
BASE = args.get('BASE', 'http://localhost:8304')
GAP = float(args.get('GAP', '1.0'))
with sync_playwright() as p:
    br = p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required'])
    for i in range(2):
        cx = br.new_context(viewport={'width': 1280, 'height': 720}, bypass_csp=True)
        page = cx.new_page()
        page.add_init_script('window.__tfTutorial = true')  # 첫 접속 모달·코치마크를 실제로 띄운다(smoke_sw1 과 같다)
        page.goto(f'{BASE}/?debug=1')
        page.wait_for_function('() => window.__tfReady === true', timeout=60000)
        time.sleep(GAP)
        page.evaluate("() => window.__tf.click('시작하기')")
        time.sleep(0.5)
        try:
            page.click('text=게스트로 시작', timeout=3000)
        except Exception:
            pass
        for _ in range(50):
            if page.evaluate('() => window.__tf.scene()') == 'hub':
                break
            time.sleep(0.1)
        time.sleep(0.5)
        t0 = time.time()
        print('  at click', page.evaluate("() => { const a = window.__tf.ctx.assets; return a.stats ? [a.stats(), a.busy()] : null; }"), flush=True)
        page.evaluate("() => window.__tf.click('네')")
        ok = None
        for _ in range(300):
            if page.evaluate("() => !!(window.__tf.tutorial && window.__tf.tutorial())"):
                ok = round(time.time() - t0, 2)
                break
            time.sleep(0.1)
        print('  scene', page.evaluate('() => window.__tf.scene()'), page.evaluate("() => { const a = window.__tf.ctx.assets; return a.stats ? [a.stats(), a.busy()] : null; }"), flush=True)
        print(BASE, 'run', i, 'tutorial ready after', ok, flush=True)
        cx.close()
    br.close()
