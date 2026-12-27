"""C1(Rules v2 전투 화면) 검수 공용 도구: 부팅, v2 전투 시작, 좌표 조작, 캡처.
tools/c1_shots.py · tools/smoke_c1.py 가 쓴다. 디버그 훅 window.__tf.c1 은 src/client/battle/v2/debug.js."""
import os
import time

BASE = os.environ.get('BASE', 'http://localhost:8272')
OUT = '/w/out/c1' if os.path.isdir('/w') else os.path.abspath('out/c1')
os.makedirs(OUT, exist_ok=True)

START_JS = """
async ({species, seed, act, kind, pouch, hp, relics, enemies, touch}) => {
  const tf = window.__tf; const ctx = tf.ctx;
  const rules = await import('/src/client/rules.js');
  const rm = await import('/src/shared/runmap.js');
  const c2 = ctx.contentV2;
  if (!c2) return { ok: false, why: 'no v2 content' };
  const v2 = await import('/src/shared/v2/index.js');
  let { run } = v2.createRun(c2, { seed, speciesId: species, dose: 0 });
  if (act > 1) { const gm = rm.generateMap(c2, { act, rngState: run.rng.map }); run = { ...run, act, map: gm.map, rng: { ...run.rng, map: gm.rngState } }; }
  if (pouch) run.pouch = { ...run.pouch, cards: pouch.map((id, i) => ({ inst: 'k' + (i + 1), id, up: { H: 0, T: 0 }, merged: false })), nextInst: pouch.length + 1 };
  if (hp) run.hp = hp;
  const n = run.map.nodes.find((x) => x.type === kind);
  if (!n) return { ok: false, why: 'no node ' + kind };
  run.map.start.push(n.id);
  const r = rules.dispatchRun(c2, run, { type: 'selectNode', node: n.id });
  if (r.run.screen !== 'battle') return { ok: false, why: 'screen ' + r.run.screen };
  if (enemies) { /* 필요하면 적 체력 조정 등은 shrink_enemies 로 */ }
  ctx.state.commitRun(r.run);
  tf.scenes.go('battle', { events: r.battleEvents });
  return { ok: true, version: r.run.rulesVersion, enemies: r.run.battle.enemies.map((e) => e.id) };
}
"""


class C1:
    def __init__(self, page):
        self.page = page
        self.errors = []
        page.on('console', lambda m: self.errors.append(m.text) if m.type == 'error' else None)
        page.on('pageerror', lambda e: self.errors.append(f'pageerror: {e}'))

    def boot(self, rules=True, tutorial=False):
        p = self.page
        if tutorial:  # 해설·튜토리얼 검수 모드(debug 에서는 기본 억제 — tutorial/progress.js)
            p.add_init_script('window.__tfTutorial = true')
        p.goto(f'{BASE}/?debug=1' + ('&rules=2' if rules else ''))
        p.wait_for_function('() => window.__tfReady === true', timeout=30000)
        time.sleep(0.8)
        p.evaluate("() => { const s = window.__tf.state; s.patchSettings({ bgm: 0, sfx: 0, tutorialDone: true, tutorialHints: false }); }")
        p.evaluate("() => window.__tf.scenes.go('login')")
        time.sleep(0.4)
        try:
            p.click('text=게스트로 시작', timeout=3000)
        except Exception:
            pass
        time.sleep(0.6)
        time.sleep(2.5)

    def start_battle(self, species='SP_glim', seed=7, act=1, kind='combat', pouch=None, hp=None, relics=None):
        self.page.evaluate("() => { if (window.__tf.c1) delete window.__tf.c1; }")
        r = self.page.evaluate(START_JS, {'species': species, 'seed': seed, 'act': act, 'kind': kind, 'pouch': pouch, 'hp': hp, 'relics': relics, 'enemies': None, 'touch': False})
        self.wait_ready()
        return r

    def wait_ready(self, timeout=15):
        t0 = time.time()
        while time.time() - t0 < timeout:
            s = self.state()
            if s and s.get('canThrow'):
                return True
            time.sleep(0.1)
        return False

    def wait_idle(self, timeout=40):
        """연출이 모두 끝나 입력을 받을 수 있을 때까지(승패로 화면이 바뀌어도 반환)."""
        t0 = time.time()
        while time.time() - t0 < timeout:
            s = self.state()
            if s is None or (s.get('canThrow') and not s.get('busy')) or s.get('ending'):
                return s
            time.sleep(0.1)
        return self.state()

    def state(self):
        return self.page.evaluate("() => window.__tf && window.__tf.c1 ? window.__tf.c1.state() : null")

    def rects(self):
        return self.page.evaluate("() => window.__tf.c1.rects()")

    def vp(self):
        return self.page.evaluate("() => { const r = document.getElementById('game').getBoundingClientRect(); return { ox: r.left, oy: r.top, w: r.width, h: r.height }; }")

    def pt(self, x, y):
        v = self.vp()
        return v['ox'] + (x + 0.5) * v['w'] / 640, v['oy'] + (y + 0.5) * v['h'] / 360

    def move(self, x, y):
        px, py = self.pt(x, y)
        self.page.mouse.move(px, py)

    def click(self, x, y, wait=0.12):
        px, py = self.pt(x, y)
        self.page.mouse.move(px, py)
        time.sleep(0.03)
        self.page.mouse.down()
        time.sleep(0.03)
        self.page.mouse.up()
        time.sleep(wait)

    def drag_up(self, x, y, dy=-70, steps=8, wait=0.05):
        px, py = self.pt(x, y)
        self.page.mouse.move(px, py)
        self.page.mouse.down()
        for i in range(1, steps + 1):
            self.page.mouse.move(px, py + dy * i / steps * self.vp()['h'] / 360)
            time.sleep(0.012)
        self.page.mouse.up()
        time.sleep(wait)

    def shot(self, name):
        path = f'{OUT}/{name}.png'
        self.page.screenshot(path=path)
        return path
