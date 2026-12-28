"""FX29b 캡처: 지도 경로 강조·휴식 만체력·강화 레이아웃·상점 구매 버튼/교체 선택·보상 분리·종족 패시브. PC(1280x720)·터치(844x390).
usage: bash tools/fx29b_srv.sh start; docker run --rm --network host -v /home/agent/work/tripflip:/w -w /w lunch-pw:1 python3 tools/fx29b_shots.py [BASE] [tag] [pc|touch] [only]"""
import os
import sys
import time
from playwright.sync_api import sync_playwright

ARGS = [a for a in sys.argv[1:] if not a.startswith('http')]
BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://localhost:8303')
TAG = ARGS[0] if ARGS else 'a'
MODE = ARGS[1] if len(ARGS) > 1 else 'pc'
ONLY = ARGS[2] if len(ARGS) > 2 else ''
ROOT = '/w' if os.path.isdir('/w') else os.path.abspath('.')
OUT = f'{ROOT}/out/fx29b'
os.makedirs(OUT, exist_ok=True)
PAGE_JS = open(f'{ROOT}/tools/ui_audit_page.js').read()


class S:
    def __init__(self, page, touch):
        self.page, self.touch, self.errs = page, touch, []
        page.on('pageerror', lambda e: self.errs.append(str(e)))
        page.on('console', lambda m: self.errs.append(m.text) if m.type == 'error' else None)

    def boot(self):
        p = self.page
        p.goto(f'{BASE}/?debug=1')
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

    def move(self, x, y):
        px, py = self.pt(x, y)
        self.page.mouse.move(px, py)
        time.sleep(0.25)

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
        path = f'{OUT}/{TAG}_{MODE}_{name}.png'
        self.page.screenshot(path=path)
        print('shot', path)

    def widgets(self):
        return self.page.evaluate("() => window.__tf.widgets().map(w => ({l: w.label, x: w.x, y: w.y, w: w.w, h: w.h}))")

    def wclick(self, label, wait=0.4):
        for w in self.widgets():
            if w['l'] and label in w['l']:
                self.click(w['x'] + w['w'] / 2, w['y'] + w['h'] / 2, wait)
                return True
        return False


def want(k):
    return not ONLY or ONLY == k


def main():
    touch = MODE == 'touch'
    with sync_playwright() as p:
        br = p.chromium.launch()
        vw, vh = (844, 390) if touch else (1280, 720)
        ctx = br.new_context(viewport={'width': vw, 'height': vh}, has_touch=touch, is_mobile=touch, bypass_csp=True)
        page = ctx.new_page()
        s = S(page, touch)
        s.boot()
        if want('species'):
            s.js("__ua.tf().scenes.go('speciesSelect'); await __ua.sleep(900);")
            s.shot('species_glim')
            s.click(166, 76)  # 두 번째 카드(무그)
            time.sleep(0.5)
            s.shot('species_moog')
            s.wclick('자세히', 0.5)
            s.shot('species_moog_detail')
        if want('map'):
            s.js("await __ua.toMap({}); await __ua.sleep(500);")
            s.click(320, 40, 1.2)  # 막 도입 연출 건너뛰기
            time.sleep(1.0)
            s.shot('map_idle')
            if not touch:
                reach = page.evaluate("() => { const r = window.__tf.ctx.state.run; return r.map.start; }")
                # 시작 노드 3개 위치(논리 좌표 = placeMap) — 호버로 경로 미리보기
                pos = page.evaluate("async () => { const m = await import('/src/client/runscreens/model.js'); const r = window.__tf.ctx.state.run; return m.placeMap(r.map).pos; }")
                for i, nid in enumerate(reach[:2]):
                    s.move(pos[nid]['x'], pos[nid]['y'])
                    s.shot(f'map_hover{i}')
                # 먼 노드(5층) 호버: 지금 자리→그 노드→보스 경로
                far = page.evaluate("() => { const r = window.__tf.ctx.state.run; const n = r.map.nodes.find((q) => q.row === 5); return n ? n.id : null; }")
                if far:
                    s.move(pos[far]['x'], pos[far]['y'])
                    s.shot('map_hover_far')
                # 이벤트 노드 이름 비노출: 이벤트 노드를 가리킨다
                ev = page.evaluate("() => { const r = window.__tf.ctx.state.run; const n = r.map.nodes.find((q) => q.type === 'event' && r.map.start.includes(q.id)); return n ? n.id : null; }")
                print('event node at start:', ev)
        if want('rest'):
            s.js("await __ua.node('rest', {}); await __ua.sleep(600);")
            s.shot('rest_full')
            s.js("await __ua.node('rest', {hp: 20}); await __ua.sleep(600);")
            s.shot('rest_hurt')
            s.js("await __ua.node('rest', {}); await __ua.sleep(600);")
            s.wclick('면 강화') or s.click(450, 290)
            time.sleep(0.9)
            s.shot('rest_upgrade_pick')
        if want('shop'):
            s.js("await __ua.node('shop', {gold: 400}); await __ua.sleep(700);")
            s.shot('shop_idle')
            # 코인 첫 칸 선택(구매 버튼 활성), 같은 칸 다시 눌러도 사지 않는다
            s.click(207, 96)
            s.shot('shop_selected')
            s.click(207, 96)
            s.shot('shop_selected_again_nobuy')
            # 소모품 칸 가득 + 소모품 선택
            s.js("await __ua.node('shop', {gold: 400, items: ['ITM_trip_candy','ITM_luck_drop','ITM_mirror_candy']}); await __ua.sleep(700);")
            full = page.evaluate("() => window.__tf.ctx.state.run.items")
            print('items', full)
            s.click(244, 185)
            s.shot('shop_item_full_selected')
            s.wclick('교체 구매') or s.wclick('구매')
            time.sleep(0.5)
            s.shot('shop_swap_modal')
        if want('reward'):
            s.js("await __ua.node('combat', {}); __ua.tf().autoWin(); await __ua.sleep(1200);")
            s.shot('reward_pick')
            s.wclick('건너뛰기')
            time.sleep(0.5)
            s.shot('reward_skip_modal')
            s.js("const m = document; ")
            s.wclick('건너뛰기', 0.8)
            time.sleep(0.8)
            s.shot('reward_after_skip')
        print('errors', s.errs[:5])
        br.close()


main()
