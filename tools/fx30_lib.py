"""FX30 공용: 캡처 하니스(FX29b 패턴). smoke_fx30.py / fx30_shots.py 가 import."""
import os
import time
from playwright.sync_api import sync_playwright

ROOT = '/w' if os.path.isdir('/w') else os.path.abspath('.')
PAGE_JS = open(f'{ROOT}/tools/ui_audit_page.js').read()


class S:
    def __init__(self, page, touch, base, out, tag):
        self.page, self.touch, self.base, self.out, self.tag, self.errs = page, touch, base, out, tag, []
        page.on('pageerror', lambda e: self.errs.append(str(e)))
        page.on('console', lambda m: self.errs.append(m.text) if m.type == 'error' else None)
        os.makedirs(out, exist_ok=True)

    def boot(self):
        p = self.page
        p.goto(f'{self.base}/?debug=1')
        p.wait_for_function('() => window.__tfReady === true', timeout=30000)
        time.sleep(0.8)
        p.evaluate("() => window.__tf.state.patchSettings({ bgm: 0, sfx: 0, tutorialDone: true, tutorialHints: false })")
        p.evaluate("() => window.__tf.scenes.go('login')")
        time.sleep(0.4)
        try:
            p.click('text=게스트로 시작', timeout=3000)
        except Exception:
            pass
        time.sleep(3)
        p.evaluate(PAGE_JS)
        p.evaluate('() => { window.__ua.rules = 2; }')

    def js(self, code):
        return self.page.evaluate('async () => {' + code + '}')

    def pt(self, x, y):
        r = self.page.evaluate('() => window.__ua.canvasRect()')
        return r['x'] + (x + 0.5) * r['w'] / 640, r['y'] + (y + 0.5) * r['h'] / 360

    def move(self, x, y, wait=0.45):
        px, py = self.pt(x, y)
        self.page.mouse.move(px, py)
        time.sleep(wait)

    def click(self, x, y, wait=0.35):
        px, py = self.pt(x, y)
        if self.touch:
            self.page.touchscreen.tap(px, py)
        else:
            self.page.mouse.move(px, py)
            time.sleep(0.05)
            self.page.mouse.down()
            time.sleep(0.04)
            self.page.mouse.up()
        time.sleep(wait)

    def shot(self, name):
        path = f'{self.out}/{name}.png'
        self.page.screenshot(path=path)
        print('shot', path)
        return path

    def widgets(self):
        return self.page.evaluate("() => window.__tf.widgets().map(w => ({l: w.label, x: w.x, y: w.y, w: w.w, h: w.h}))")

    def wclick(self, label, wait=0.4):
        for w in self.widgets():
            if w['l'] and label in w['l']:
                self.click(w['x'] + w['w'] / 2, w['y'] + w['h'] / 2, wait)
                return True
        return False


def session(fn, base, tag, mode):
    touch = mode == 'touch'
    with sync_playwright() as p:
        br = p.chromium.launch()
        vw, vh = (844, 390) if touch else (1280, 720)
        ctx = br.new_context(viewport={'width': vw, 'height': vh}, has_touch=touch, is_mobile=touch, bypass_csp=True)
        page = ctx.new_page()
        s = S(page, touch, base, f'{ROOT}/out/fx30', f'{tag}_{mode}')
        s.boot()
        fn(s)
        print('errors', s.errs[:5])
        br.close()
