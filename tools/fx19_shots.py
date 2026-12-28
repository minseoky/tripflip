"""FX19 캡처: 사용형 유물 테두리·이펙트. 사용: docker run ... python3 tools/fx19_shots.py BASE [pc|land] [v2|v1|run]
캡처: out/fx19/*.png (유물 줄 확대 크롭 + 전체)"""
import json
import os
import sys
import time
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8282'
VP = sys.argv[2] if len(sys.argv) > 2 else 'pc'
WHICH = sys.argv[3] if len(sys.argv) > 3 else 'v2'
OUT = '/w/out/fx19'
os.makedirs(OUT, exist_ok=True)
SIZES = {'pc': (1280, 720), 'land': (844, 390)}
W, H = SIZES[VP]
START_JS = open('/w/tools/fx19_start.js').read()

try:
    from PIL import Image
except Exception:
    Image = None


class T:
    def __init__(self, pg):
        self.pg = pg
        self.errors = []
        pg.on('console', lambda m: self.errors.append(m.text) if m.type == 'error' and 'diag' not in m.text else None)
        pg.on('pageerror', lambda e: self.errors.append(f'pageerror: {e}'))

    def vp(self):
        return self.pg.evaluate("() => { const r = document.getElementById('game').getBoundingClientRect(); return { ox: r.left, oy: r.top, w: r.width, h: r.height }; }")

    def pt(self, x, y):
        v = self.vp()
        return v['ox'] + (x + 0.5) * v['w'] / 640, v['oy'] + (y + 0.5) * v['h'] / 360

    def move(self, x, y):
        px, py = self.pt(x, y)
        self.pg.mouse.move(px, py)

    def click(self, x, y, wait=0.15):
        px, py = self.pt(x, y)
        self.pg.mouse.move(px, py)
        time.sleep(0.03)
        self.pg.mouse.down()
        time.sleep(0.03)
        self.pg.mouse.up()
        time.sleep(wait)

    def shot(self, name, crop=None, zoom=3):
        """crop = 논리좌표 (x, y, w, h) 이면 그 영역만 확대 저장(함께 전체도 저장)."""
        path = f'{OUT}/{name}.png'
        self.pg.screenshot(path=path)
        if crop:
            v = self.vp()
            sx, sy = v['w'] / 640, v['h'] / 360
            self.pg.screenshot(path=f'{OUT}/{name}_crop.png', clip={'x': v['ox'] + crop[0] * sx, 'y': v['oy'] + crop[1] * sy, 'width': crop[2] * sx, 'height': crop[3] * sy})

    def ev(self, js, arg=None):
        return self.pg.evaluate(js, arg) if arg is not None else self.pg.evaluate(js)

    def boot(self, rules):
        p = self.pg
        p.goto(f'{BASE}/?debug=1' + ('&rules=2' if rules == 2 else '&rules=1'))
        p.wait_for_function('() => window.__tfReady === true', timeout=30000)
        time.sleep(0.8)
        p.evaluate("() => { const s = window.__tf.state; s.patchSettings({ bgm: 0, sfx: 0, tutorialDone: true, tutorialHints: false }); }")
        p.evaluate("() => window.__tf.scenes.go('login')")
        time.sleep(0.4)
        try:
            p.click('text=게스트로 시작', timeout=3000)
        except Exception:
            pass
        time.sleep(3.0)

    def wait_ready(self, key, timeout=20):
        t0 = time.time()
        while time.time() - t0 < timeout:
            s = self.pg.evaluate(f"() => window.__tf && window.__tf.{key} ? window.__tf.{key}.state() : null")
            if s and s.get('canThrow'):
                return s
            time.sleep(0.1)
        return None


ROW = (80, 0, 330, 32)


def battle(t, ver):
    key = 'c1' if ver == 2 else 'k2'
    relics = ['REL_lucky_antenna', 'REL_flip_glove', 'REL_chitin_plate', 'REL_time_loop', 'REL_retoss_token', 'REL_eel_coil'] if ver == 2 else ['REL_flip_glove', 'REL_time_loop', 'REL_retoss_token']
    t.boot(ver)
    t.ev(f"() => {{ window.__fx19v = {1 if ver == 1 else 2}; window.__fx19relics = {json.dumps(relics)}; return 1; }}")
    t.ev("() => { if (window.__tf.c1) delete window.__tf.c1; if (window.__tf.k2) delete window.__tf.k2; }")
    print(t.ev(START_JS))
    st = t.wait_ready(key)
    print('ready', bool(st))
    time.sleep(0.12)
    t.shot(f'{ver}_flash_{VP}', ROW)  # 막 시작: 사용 가능 번쩍(첫 관측)
    time.sleep(1.0)
    t.shot(f'{ver}_blocked_{VP}', ROW)  # 판이 비어 글러브류는 불가, 시간 고리는 ready
    cell = lambda i: (88 + i * 26 + 13, 14)
    gi = relics.index('REL_flip_glove')
    ti = relics.index('REL_time_loop')
    t.move(*cell(gi)); time.sleep(0.4)
    t.shot(f'{ver}_tip_blocked_{VP}')
    t.move(*cell(ti)); time.sleep(0.4)
    t.shot(f'{ver}_tip_ready_{VP}')
    t.move(300, 200)
    # 코인 하나 던진다
    t.ev(f"() => window.__tf.{key}.throwCoin ? window.__tf.{key}.throwCoin() : null")
    time.sleep(0.5)
    for _ in range(80):
        s = t.pg.evaluate(f"() => window.__tf.{key}.state()")
        if s and s.get('canAct') is not False and s.get('table', 1) >= 1 and not s.get('busy'):
            break
        time.sleep(0.15)
    time.sleep(0.6)
    t.shot(f'{ver}_ready_{VP}', ROW)
    t.move(*cell(ti)); time.sleep(0.3)
    t.click(*cell(ti), wait=0.0)
    for i, d in enumerate((0.12, 0.2, 0.3)):
        time.sleep(d)
        t.shot(f'{ver}_wave{i}_{VP}', ROW)
    time.sleep(1.2)
    t.move(*cell(ti)); time.sleep(0.4)
    t.shot(f'{ver}_used_{VP}', ROW)
    t.shot(f'{ver}_tip_used_{VP}')
    t.ev(f"() => {{ const S = window.__tf.{key}.S; S.disp.sealed.push('REL_flip_glove'); }}")
    t.move(300, 200); time.sleep(0.3)
    t.shot(f'{ver}_sealed_{VP}', ROW)
    t.move(*cell(gi)); time.sleep(0.4)
    t.shot(f'{ver}_tip_sealed_{VP}')
    t.ev("() => window.__tf.state.patchSettings({ reduceFx: true })")
    t.ev(f"() => {{ const S = window.__tf.{key}.S; S.disp.sealed.length = 0; }}")
    t.move(300, 200); time.sleep(0.5)
    t.shot(f'{ver}_reduce_{VP}', ROW)
    t.ev("() => window.__tf.state.patchSettings({ reduceFx: false })")


RUN_JS = """
async ({relics, go}) => {
  const tf = window.__tf; const ctx = tf.ctx;
  const v2 = await import('/src/shared/v2/index.js');
  const v2run = await import('/src/shared/v2/run.js');
  const nav = await import('/src/client/nav.js');
  const rules = await import('/src/client/rules.js');
  const c = ctx.contentV2;
  let { run } = v2.createRun(c, { seed: 11, speciesId: 'SP_glim', dose: 0 });
  for (const r of relics) { const g = v2run.gainRelic(c, run, r); run = g.run; }
  if (go === 'map') { ctx.state.commitRun(run); tf.scenes.go('runMap'); return 'map'; }
  const n = run.map.nodes.find((x) => x.type === go);
  run.map.start.push(n.id);
  const r = rules.dispatchRun(c, run, { type: 'selectNode', node: n.id });
  run = r.run;
  ctx.state.commitRun(run);
  tf.scenes.go(nav.sceneForRunScreen(run.screen), r.battleEvents ? { events: r.battleEvents } : undefined);
  return run.screen;
}
"""


def runscreens(t):
    t.boot(2)
    few = ['REL_lucky_antenna', 'REL_flip_glove', 'REL_chitin_plate', 'REL_time_loop']
    print(t.ev(RUN_JS, {'relics': few, 'go': 'map'}))
    time.sleep(3.5)
    t.shot(f'run_hud_{VP}', ROW)
    relics = ['REL_lucky_antenna', 'REL_spore_cap', 'REL_chitin_plate', 'REL_eel_coil', 'REL_void_pupil', 'REL_twin_bell', 'REL_insurance', 'REL_chill_stone', 'REL_hot_sauce', 'REL_weighted_coin', 'REL_tails_charm', 'REL_rabbit_foot', 'REL_flip_glove', 'REL_time_loop', 'REL_retoss_token']
    print(t.ev(RUN_JS, {'relics': relics, 'go': 'map'}))
    time.sleep(3.0)
    t.shot(f'run_hud16_{VP}', ROW)
    n = len(relics)
    fit = t.ev("async (n) => { const h = await import('/src/client/runscreens/hud.js'); return h.relicSlotsFit(n); }", n)
    mx, my = 84 + fit * 26 + 12, 15
    t.move(mx - 30, my + 60); time.sleep(0.1)
    t.move(mx, my); time.sleep(0.6)
    t.shot(f'run_tray_{VP}')
    # 트레이 안의 시간 고리 칸에 호버
    t.move(84 + 12 + 6 + 28 * 1 + 14, 32 + 6 + 12 + 14); time.sleep(0.5)
    t.shot(f'run_tray_tip_{VP}')
    t.pg.keyboard.press('Escape')
    # 유물 보기
    t.ev("() => window.__tf.scenes.push('relicView', { tab: 'relic', select: 12 })")
    time.sleep(1.2)
    t.shot(f'relicview_{VP}')
    # 상점·보상
    print(t.ev(RUN_JS, {'relics': few, 'go': 'shop'}))
    time.sleep(2.5)
    t.shot(f'shop_{VP}')
    print(t.ev(RUN_JS, {'relics': few, 'go': 'combat'}))
    time.sleep(1.5)
    t.ev('() => window.__tf.autoWin()')
    time.sleep(3.0)
    t.shot(f'reward_{VP}')


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(viewport={'width': W, 'height': H}, bypass_csp=True, device_scale_factor=3, has_touch=(VP == 'land'))
        t = T(ctx.new_page())
        if WHICH == 'v2':
            battle(t, 2)
        elif WHICH == 'v1':
            battle(t, 1)
        else:
            runscreens(t)
        print('errors', t.errors[:8])
        b.close()


main()
