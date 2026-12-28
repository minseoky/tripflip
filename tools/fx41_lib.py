"""FX41 공용: 캡처 하니스(FX30 패턴) + 터치 더블탭·롱프레스·Shift 호버. smoke_fx41.py / tooltip_audit_fx41.py 가 import."""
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
        p.goto(f'{self.base}/?debug=1' + (f"&tipsize={os.environ['TIPSIZE']}" if os.environ.get('TIPSIZE') else ''))  # FX36: 툴팁 글자 크기 QA 덮어쓰기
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

    def cdp(self):
        if not hasattr(self, '_cdp'):
            self._cdp = self.page.context.new_cdp_session(self.page)
        return self._cdp

    def longpress(self, x, y, hold=0.7, wait=0.4):
        """터치 길게 누르기(손가락을 떼지 않고 hold 초 유지한 뒤 뗀다)."""
        px, py = self.pt(x, y)
        c = self.cdp()
        c.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': px, 'y': py}]})
        time.sleep(hold)
        c.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
        time.sleep(wait)

    def dtap(self, x, y, gap=0.12, wait=0.4):
        """더블탭(두 번 빠르게)."""
        px, py = self.pt(x, y)
        self.page.touchscreen.tap(px, py)
        time.sleep(gap)
        self.page.touchscreen.tap(px, py)
        time.sleep(wait)

    def tap(self, x, y, wait=0.4):
        px, py = self.pt(x, y)
        self.page.touchscreen.tap(px, py)
        time.sleep(wait)

    def shift_move(self, x, y, wait=0.5):
        """Shift 를 누른 채 호버."""
        px, py = self.pt(x, y)
        self.page.keyboard.down('Shift')
        self.page.mouse.move(px, py)
        time.sleep(wait)

    def shift_up(self):
        self.page.keyboard.up('Shift')

    def tips(self):
        """최근 그려진 툴팁·키워드 패널 사각형."""
        return self.page.evaluate("() => { const l = (window.__tf.tipDrawn || []).filter(t => Date.now() - t.at < 400); if (!l.length) return []; const m = Math.max(...l.map(t => t.at)); const seen = new Set(); return l.filter(t => t.at >= m - 40).filter(t => { const k = [t.kind, t.x, t.y, t.w, t.h].join(); if (seen.has(k)) return false; seen.add(k); return true; }); }")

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
        s = S(page, touch, base, f'{ROOT}/out/fx41', f'{tag}_{mode}')
        s.boot()
        fn(s)
        print('errors', s.errs[:5])
        br.close()


# ───────── 공용 검사(smoke_fx41.py · tooltip_audit.py --fx41) ─────────
FAILS = []


def inter(a, b):
    return min(a['x'] + a['w'], b['x'] + b['w']) > max(a['x'], b['x']) and min(a['y'] + a['h'], b['y'] + b['h']) > max(a['y'], b['y'])


def verdict(name, ok, why=''):
    print(('PASS' if ok else 'FAIL'), name, why)
    if not ok:
        FAILS.append(name)


def kinds(tips):
    return sorted(t['kind'] for t in tips)


def check_level(s, name, want, need_kw=True):
    """want = 'basic'(코인 툴팁 1개·키워드 패널 0) | 'detail'(코인 툴팁 1개·키워드 패널 겹침 0) | 'none'."""
    tips = s.tips()
    coin = [t for t in tips if t['kind'] == 'coin']
    kw = [t for t in tips if t['kind'] == 'kw']
    if want == 'none':
        verdict(name, not coin and not kw, f'{kinds(tips)}')
        return tips
    ok = len(coin) == 1
    why = f'{kinds(tips)}'
    if want == 'basic':
        ok = ok and not kw
    else:
        ok = ok and (len(kw) >= 1 or not need_kw)
        for k in kw:
            if inter(k, coin[0]):
                ok = False
                why += f' 키워드 패널이 코인 툴팁을 가림 {k} ↔ {coin[0]}'
    for t in coin + kw:
        if t['x'] < 0 or t['y'] < 0 or t['x'] + t['w'] > 640 or t['y'] + t['h'] > 360:
            ok = False
            why += f' 화면 밖 {t}'
    verdict(name, ok, why)
    return tips


def reward_setup(s, idx):
    """보상 코인 3장: idx 칸에 독침 핀, 나머지는 다른 코인."""
    others = ['BAS_jab', 'UNC_triple_threat']
    coins = []
    for i in range(3):
        coins.append('UNC_venom_pin' if i == idx else others.pop(0))
    s.js("await __ua.node('combat', {}); __ua.tf().autoWin(); await __ua.sleep(900);"
         f"__ua.tf().ctx.state.run.reward.coins = {coins!r}; __ua.tf().scenes.go('reward'); await __ua.sleep(900);")


def cells(s):
    return s.page.evaluate("() => { const c = window.__tf.scenes.current(); return c && c.scene.debugCells ? c.scene.debugCells() : []; }")


def buttons_clear(s, name, tips):
    """툴팁·키워드 패널이 활성 버튼 위젯(라벨 있는 것)을 가리지 않는다."""
    bad = [w['l'] for t in tips for w in s.widgets() if w['l'] and w['w'] > 0 and inter(t, w)]
    verdict(name + ':버튼 안 가림', not bad, str(bad))


def reward_audit(s, mode):
    """보상 선택창 3장(왼/가운데/오른쪽) × 기본/상세 × (PC·터치): 키워드가 2개 이상인 코인(독침 핀)으로 툴팁·키워드 패널 교차 0.
    시나리오 이름: reward_coin_pick_venom_pin_{left,mid,right}."""
    for idx, side in enumerate(['left', 'mid', 'right']):
        base = f'reward_coin_pick_venom_pin_{side}[{mode}]'
        reward_setup(s, idx)
        c = cells(s)[idx]
        if mode == 'touch':
            s.tap(c['x'], c['y'], 0.5)
        else:
            s.move(c['x'], c['y'], 0.6)
        tips = check_level(s, f'{base}/basic', 'basic')
        buttons_clear(s, f'{base}/basic', tips)
        if mode == 'touch':
            s.longpress(c['x'], c['y'], 0.7, 0.5)
        else:
            s.shift_move(c['x'] + 1, c['y'], 0.6)
        tips = check_level(s, f'{base}/detail', 'detail')
        buttons_clear(s, f'{base}/detail', tips)
        if mode != 'touch':
            s.shift_up()


def still_audit(s, name, x, y, secs=(0.2, 1, 2.5, 4, 8)):
    """같은 자리에 가만히 있는 시간별로 기본 툴팁 하나만 유지되는지(두 번째 패널이 안 생김). PC 마우스."""
    s.move(x, y, 0.0)
    t0 = time.time()
    for sec in secs:
        wait = sec - (time.time() - t0)
        if wait > 0:
            time.sleep(wait)
        tips = s.tips()
        coin = [t for t in tips if t['kind'] == 'coin']
        verdict(f'{name}/still_{sec}s', len(coin) <= 1 and not [t for t in tips if t['kind'] == 'kw'] and (sec < 0.5 or len(coin) == 1), kinds(tips))
