"""FX27 디버그: 새 사용자 → 튜토리얼 '네' 이후 콘솔 오류 출력."""
import time
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    br = p.chromium.launch()
    ctx = br.new_context(viewport={'width': 1280, 'height': 720}, bypass_csp=True)
    page = ctx.new_page()
    page.add_init_script('window.__tfTutorial = true')
    page.on('pageerror', lambda e: print('PAGEERR', str(e)[:300]))
    page.on('console', lambda m: print('CONSOLE', m.type, m.text[:300]) if m.type in ('error', 'warning') else None)
    page.goto('http://localhost:8298/?debug=1')
    page.wait_for_function('() => window.__tfReady === true', timeout=60000)
    time.sleep(1)
    page.evaluate("() => window.__tf.scenes.go('login')")
    time.sleep(0.5)
    try:
        page.click('text=게스트로 시작', timeout=3000)
    except Exception:
        pass
    time.sleep(3)
    print('scene', page.evaluate("() => window.__tf.scenes.current().id"))
    print([w['label'] for w in page.evaluate('() => window.__tf.widgets()')])
    page.evaluate("() => window.__tf.click('네')")
    time.sleep(3)
    print('scene', page.evaluate("() => window.__tf.scenes.current().id"), page.evaluate('() => !!window.__tf.tutorial && !!window.__tf.tutorial()'))
    br.close()
