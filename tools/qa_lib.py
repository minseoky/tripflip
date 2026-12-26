"""QA 공용 드라이버(탐색용). tools/smoke.py 가 같은 코드를 내장한다."""
import json
import os
import time

OUT = '/w/out/qa' if os.path.isdir('/w') else os.path.abspath('out/qa')
os.makedirs(OUT, exist_ok=True)

JS_BUTTONS = """() => {
  const c = window.__dsr.ctx; const now = performance.now(); const out = [];
  for (const s of (c.debugButtonSets || [])) {
    if (now - s.debugLastRender() > 250) continue;
    for (const b of s.debugItems()) out.push({ id: b.id, label: b.label, x: b.x, y: b.y, w: b.w, h: b.h, disabled: !!b.disabled });
  }
  return out;
}"""


_SHOT_N = [0]


class G:
    def __init__(self, page, base):
        self.page = page
        self.base = base
        self.logs = []

    def scene(self):
        return self.page.evaluate("() => { const c = window.__dsr.ctx.scenes.current(); return c ? c.id : null }")

    def stack(self):
        return self.page.evaluate("() => window.__dsr.ctx.scenes.stack()")

    def run(self):
        return self.page.evaluate("""() => { const r = window.__dsr.ctx.state.run; return r ? { screen: r.screen, outcome: r.outcome, hp: r.hp, gold: r.gold, pos: r.pos, chapter: r.chapter } : null }""")

    def buttons(self):
        return self.page.evaluate(JS_BUTTONS)

    def vp(self):
        return self.page.evaluate("() => { const v = window.__dsr.ctx.renderer.viewport; const r = document.getElementById('game').getBoundingClientRect(); return { ox: r.left, oy: r.top, w: r.width, h: r.height } }")

    def pt(self, x, y):
        v = self.vp()
        return v['ox'] + (x + 0.5) * v['w'] / 640, v['oy'] + (y + 0.5) * v['h'] / 360

    def move(self, x, y):
        px, py = self.pt(x, y)
        self.page.mouse.move(px, py)

    def click(self, x, y, button='left', wait=0.12):
        self.page.bring_to_front()  # 다른 컨텍스트를 닫은 뒤 rAF 가 멈추는 헤드리스 현상 방지
        px, py = self.pt(x, y)
        self.page.mouse.move(px, py)
        time.sleep(0.05)
        self.page.mouse.down(button=button)
        time.sleep(0.04)
        self.page.mouse.up(button=button)
        time.sleep(wait)

    def tap(self, x, y, wait=0.15):
        px, py = self.pt(x, y)
        self.page.touchscreen.tap(px, py)
        time.sleep(wait)

    def find(self, key):
        for b in self.buttons():
            if b['id'] == key or (b['label'] and key in b['label']):
                return b
        return None

    def click_btn(self, key, wait=0.2, timeout=3.0):
        t0 = time.time()
        while time.time() - t0 < timeout:
            b = self.find(key)
            if b and not b['disabled']:
                self.click(b['x'] + b['w'] // 2, b['y'] + b['h'] // 2, wait=wait)
                return True
            time.sleep(0.1)
        return False

    def key(self, k, wait=0.12):
        self.page.keyboard.press(k)
        time.sleep(wait)

    def shot(self, name):
        _SHOT_N[0] += 1
        p = f'{OUT}/{_SHOT_N[0]:02d}_{name}.png'
        self.page.screenshot(path=p)
        return p

    def wait_scene(self, sid, timeout=8.0):
        t0 = time.time()
        while time.time() - t0 < timeout:
            if self.scene() == sid:
                return True
            time.sleep(0.1)
        return False
