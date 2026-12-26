"""K2 모바일 검수: 세로(390×844)·가로(844×390) 터치. 전투 화면 캡처, 터치 드래그 던지기, 길게 누르기 툴팁, 정산 탭.
사용: python3 tools/mobile_k2.py"""
import os
import sys
import time
from playwright.sync_api import sync_playwright
sys.path.insert(0, '/w/tools') if os.path.isdir('/w') else sys.path.insert(0, 'tools')
from k2_lib import K2, OUT  # noqa: E402

checks = []


def check(name, ok, extra=''):
    checks.append((name, bool(ok)))
    print(('PASS ' if ok else 'FAIL ') + name + (f'  {extra}' if extra else ''), flush=True)


class Touch:
    def __init__(self, page, k):
        self.page = page
        self.k = k
        self.cdp = page.context.new_cdp_session(page)

    def _send(self, typ, pts):
        self.cdp.send('Input.dispatchTouchEvent', {'type': typ, 'touchPoints': [{'x': x, 'y': y, 'id': 1} for x, y in pts]})

    def drag(self, x, y, dy=-70, steps=10, hold=0.0):
        px, py = self.k.pt(x, y)
        self._send('touchStart', [(px, py)])
        if hold:
            time.sleep(hold)
        for i in range(1, steps + 1):
            qx, qy = self.k.pt(x, y + dy * i / steps)
            self._send('touchMove', [(qx, qy)])
            time.sleep(0.012)
        self._send('touchEnd', [])

    def press(self, x, y, hold=0.6):
        px, py = self.k.pt(x, y)
        self._send('touchStart', [(px, py)])
        time.sleep(hold)
        return lambda: self._send('touchEnd', [])

    def tap(self, x, y):
        px, py = self.k.pt(x, y)
        self._send('touchStart', [(px, py)])
        time.sleep(0.05)
        self._send('touchEnd', [])


with sync_playwright() as p:
    b = p.chromium.launch()
    for tag, vp in (('portrait', {'width': 390, 'height': 844}), ('landscape', {'width': 844, 'height': 390})):
        ctx = b.new_context(viewport=vp, bypass_csp=True, has_touch=True, is_mobile=True, device_scale_factor=2)
        page = ctx.new_page()
        k = K2(page)
        k.boot()
        k.start_battle('SP_glim', 7, 1, 'combat')
        time.sleep(0.5)
        k.shot(f'mobile_{tag}_1')
        t = Touch(page, k)
        rc = k.rects()
        h = rc['hand'][1]
        # 길게 누르기 → 툴팁
        up = t.press(h['cx'], h['cy'], hold=0.7)
        k.shot(f'mobile_{tag}_tip')
        up()
        time.sleep(0.3)
        # 터치 드래그로 던지기
        before = k.state()['table']
        t.drag(h['cx'], h['cy'], -70)
        time.sleep(1.5)
        s = k.state()
        check(f'{tag} 터치 드래그 던지기', s['table'] == before + 1 or s['flights'] > 0, str(s['table']))
        # 한 번 더 던지고 정산 탭
        for _ in range(40):
            if k.state()['canThrow']:
                break
            time.sleep(0.1)
        rc = k.rects()
        t.drag(rc['hand'][0]['cx'], rc['hand'][0]['cy'], -70)
        time.sleep(1.8)
        k.shot(f'mobile_{tag}_2')
        for _ in range(60):
            if k.state()['canAct']:
                break
            time.sleep(0.1)
        rc = k.rects()
        t.tap(rc['cashout']['cx'], rc['cashout']['cy'])
        time.sleep(1.2)
        k.shot(f'mobile_{tag}_cashout')
        check(f'{tag} 정산 탭', k.state()['resolving'] or k.state()['turn'] >= 2 or k.state()['screen'] != 'battle')
        ctx.close()
    bad = [n for n, ok in checks if not ok]
    print(f'{len(checks) - len(bad)}/{len(checks)} 통과')
    b.close()
