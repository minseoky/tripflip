"""K6 공용: 튜토리얼 전투를 UI 입력(마우스·키보드·터치)만으로 끝까지 진행하는 봇 + 캡처 도구.
디버그 훅은 상태 읽기에만 쓴다: window.__tf.tutorial()(스포트라이트 상태), window.__tf.k2.rects()(UI 좌표)."""
import os
import sys
import time

for _a in sys.argv[1:]:
    if '=' in _a and not _a.startswith('http'):
        _k, _v = _a.split('=', 1)
        os.environ[_k] = _v
os.environ.setdefault('BASE', 'http://localhost:8237')
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from qa2_lib import Q, VPS  # noqa: E402

OUT = '/w/out/k6' if os.path.isdir('/w') else os.path.abspath('out/k6')
os.makedirs(OUT, exist_ok=True)

TUT_JS = "() => (window.__tf.tutorial ? window.__tf.tutorial() : null)"
# 단계 id → (던질 코인 id) / 'any' 첫 손패 / 'call' / 'cashout'
THROW = {'throw1': 'BAS_jab', 'throw2': 'GLM_star_chart', 'throw3': 'GLM_fortune_dart', 'throw4': 'BAS_shell', 'risk1': 'any', 'risk2': 'any', 'risk3': 'any'}
CASHOUT = {'cashout1', 'endturn', 'finish'}


class K6(Q):
    def boot(self, **kw):
        # ?debug=1 페이지도 첫 접속 모달·런 코치마크를 띄우게 한다(기본은 기존 스모크 보호를 위해 숨김)
        self.page.add_init_script('window.__tfTutorial = true')
        return super().boot(**kw)

    def coach(self):
        return self.page.evaluate('() => (window.__tf.coach ? window.__tf.coach() : null)')

    def run_coach(self, tag, shots=True, advance='Enter', limit=12):
        """런 화면 코치마크를 단계마다 캡처하며 키보드로 끝까지 넘긴다. 반환 = 본 단계 id 목록."""
        ids = []
        t0 = time.time()
        while time.time() - t0 < 12 and len(ids) < limit:
            d = self.coach()
            if not d:
                if ids:
                    break
                time.sleep(0.2)
                continue
            if d['phase'] != 'show' or d['gated']:
                time.sleep(0.15)
                continue
            if d['id'] not in ids:
                ids.append(d['id'])
                time.sleep(0.2)
                if shots:
                    self.shot(f'{tag}_{len(ids)}_{d["id"]}')
            self.page.keyboard.press(advance)
            time.sleep(0.25)
        return ids

    def shot(self, name):
        self.page.screenshot(path=f'{OUT}/{self.tag}_{name}.png')

    def vp(self):
        return self.page.evaluate("() => { const r = document.getElementById('game').getBoundingClientRect(); return { ox: r.left, oy: r.top, w: r.width, h: r.height }; }")

    def pt(self, x, y):
        v = self.vp()
        return v['ox'] + (x + 0.5) * v['w'] / 640, v['oy'] + (y + 0.5) * v['h'] / 360

    def mclick(self, x, y, wait=0.12):
        px, py = self.pt(x, y)
        m = self.page.mouse
        m.move(px, py)
        time.sleep(0.03)
        m.down()
        time.sleep(0.04)
        m.up()
        time.sleep(wait)

    def drag_up(self, x, y, dy=-80, steps=8):
        m = self.page.mouse
        px, py = self.pt(x, y)
        m.move(px, py)
        m.down()
        for i in range(1, steps + 1):
            qx, qy = self.pt(x, y + dy * i / steps)
            m.move(qx, qy)
            time.sleep(0.012)
        m.up()
        time.sleep(0.1)

    def tut(self):
        return self.page.evaluate(TUT_JS)

    def rects(self):
        return self.page.evaluate("() => window.__tf.k2 ? window.__tf.k2.rects() : null")

    def hand_xy(self, want):
        r = self.rects()
        if not r or not r['hand']:
            return None
        for c in r['hand']:
            if want == 'any' or c['id'] == want:
                return c['cx'], c['cy']
        return None

    def press_next(self, d):
        b = d['buttons']['next']
        self.mclick(b['x'] + b['w'] // 2, b['y'] + b['h'] // 2)

    def do_action(self, d):
        """현재 action 단계의 안내대로 UI 입력을 한다. 했으면 True."""
        sid = d['id']
        if sid in THROW:
            xy = self.hand_xy(THROW[sid])
            if not xy:
                return False
            self.drag_up(xy[0], xy[1])
            return True
        if sid == 'callpick':
            r = self.rects()
            self.mclick(r['callH']['cx'], r['callH']['cy'])
            return True
        if sid in CASHOUT:
            r = self.rects()
            self.mclick(r['cashout']['cx'], r['cashout']['cy'])
            return True
        return False

    def run_tutorial(self, shots=True, tag='', on_step=None, max_loops=1500, stop_after=None):
        """튜토리얼 전투를 끝까지(허브로 돌아올 때까지) UI 입력으로 진행. 반환 = 방문한 [(id, kind)]."""
        seen = []
        ids = set()
        last_act = 0
        for _ in range(max_loops):
            d = self.tut()
            if not d:
                if self.scene() == 'hub' and seen:
                    break
                time.sleep(0.15)
                continue
            if d['phase'] != 'show':
                time.sleep(0.1)
                continue
            if d['id'] not in ids:
                ids.add(d['id'])
                seen.append((d['id'], d['kind']))
                time.sleep(0.2)
                d = self.tut() or d
                if shots:
                    self.shot(f"{tag}s{len(seen):02d}_{d['id']}")
                if on_step:
                    on_step(self, d)
                if stop_after and d['id'] == stop_after:
                    return seen
            if d['kind'] == 'info':
                self.press_next(d)
                time.sleep(0.15)
            elif d['kind'] == 'action':
                if time.time() - last_act > 0.9:
                    last_act = time.time()
                    self.do_action(d)
                time.sleep(0.1)
            else:
                time.sleep(0.15)
        return seen
