"""K2 전투 검수 공용 도구: 페이지 준비, 전투 시작(종족·막·노드 종류 지정), UI 좌표 기반 마우스/터치 조작, 프레임 캡처.
tools/shots_k2.py · tools/smoke_k2.py 가 쓴다. 디버그 훅(window.__tf.k2)은 src/client/battle/debug.js."""
import json
import os
import time

BASE = os.environ.get('BASE', 'http://localhost:8232')
OUT = '/w/out/k2' if os.path.isdir('/w') else os.path.abspath('out/k2')
os.makedirs(OUT, exist_ok=True)

START_JS = """
async ({species, seed, act, kind, pouch, items, hp, relics}) => {
  const tf = window.__tf; const ctx = tf.ctx;
  const rm = await import('/src/shared/runmap.js');
  const rr = await import('/src/shared/run.js');
  let { run } = rr.createRun(ctx.content, { seed, speciesId: species, dose: 0 });
  if (act > 1) { const gm = rm.generateMap(ctx.content, { act, rngState: run.rng.map }); run = { ...run, act, map: gm.map, rng: { ...run.rng, map: gm.rngState } }; }
  if (pouch) run.pouch = { ...run.pouch, cards: pouch.map((id, i) => ({ inst: 'k' + (i + 1), id, up: { H: 0, T: 0 }, merged: false })), nextInst: pouch.length + 1 };
  if (items) run.items = run.items.map((x, i) => (items[i] === undefined ? x : items[i]));
  if (hp) run.hp = hp;
  if (relics) { for (const r of relics) { const g = rr.gainRelic(ctx.content, run, r); run = g.run; } }
  const n = run.map.nodes.find((x) => x.type === kind);
  if (!n) return { ok: false, why: 'no node ' + kind };
  run.map.start.push(n.id);
  const r = rr.dispatchRun(ctx.content, run, { type: 'selectNode', node: n.id });
  if (r.run.screen !== 'battle') return { ok: false, why: 'screen ' + r.run.screen };
  ctx.state.commitRun(r.run);
  tf.scenes.go('battle', { events: r.battleEvents });
  return { ok: true, enemies: r.run.battle.enemies.map((e) => e.id) };
}
"""


class K2:
    def __init__(self, page):
        self.page = page
        self.errors = []
        page.on('console', lambda m: self.errors.append(m.text) if m.type == 'error' else None)
        page.on('pageerror', lambda e: self.errors.append(f'pageerror: {e}'))

    # ── 부팅 ──
    def boot(self):
        p = self.page
        p.goto(f'{BASE}/?debug=1&rules=1')
        p.wait_for_function('() => window.__tfReady === true', timeout=30000)
        time.sleep(0.8)
        p.evaluate("() => { const s = window.__tf.state; s.patchSettings({ bgm: 0, sfx: 0, tutorialDone: true, tutorialHints: false }); }")
        # 게스트로 시작해 세이브를 만든다
        p.evaluate("() => window.__tf.scenes.go('login')")
        time.sleep(0.4)
        try:
            p.click('text=게스트로 시작', timeout=3000)
        except Exception:
            pass
        time.sleep(0.6)
        # 모든 에셋이 로드될 때까지
        time.sleep(2.5)

    def start_battle(self, species='SP_glim', seed=7, act=1, kind='combat', pouch=None, items=None, hp=None, relics=None, freeze=False):
        """freeze=True 면 씬이 열리자마자 시간을 멈춘다(도입 연출을 틱 단위로 보려고)."""
        self.page.evaluate(f"() => {{ window.__k2FreezeOnEnter = {'true' if freeze else 'false'}; if (window.__tf.k2) delete window.__tf.k2; }}")
        r = self.page.evaluate(START_JS, {'species': species, 'seed': seed, 'act': act, 'kind': kind, 'pouch': pouch, 'items': items, 'hp': hp, 'relics': relics})
        if freeze:
            t0 = time.time()
            while time.time() - t0 < 15 and not self.page.evaluate("() => !!(window.__tf.k2)"):
                time.sleep(0.05)
        else:
            self.wait_ready()
        return r

    def shrink_enemies(self, hp):
        """QA 보조: 적(보스 포함)의 체력·최대 체력을 hp 로 줄여 전투를 짧게 만든다(엔진·표시 상태 모두)."""
        self.page.evaluate("""(hp) => {
          const S = window.__tf.k2.S;
          for (const e of S.run.battle.enemies) { e.hp = Math.min(e.hp, hp); e.maxHp = Math.min(e.maxHp, hp); }
          for (const e of S.disp.enemies) { e.hp = Math.min(e.hp, hp); e.maxHp = Math.min(e.maxHp, hp); }
          for (const u of S.stage.units.values()) { u.hpShown = Math.min(u.hpShown, hp); u.hpGhost = 1; }
        }""", hp)

    def wait_ready(self, timeout=15):
        t0 = time.time()
        while time.time() - t0 < timeout:
            s = self.state()
            if s and s.get('canThrow'):
                return True
            time.sleep(0.1)
        return False

    # ── 질의 ──
    def state(self):
        return self.page.evaluate("() => window.__tf && window.__tf.k2 ? window.__tf.k2.state() : null")

    def rects(self):
        return self.page.evaluate("() => window.__tf.k2.rects()")

    def vp(self):
        return self.page.evaluate("() => { const r = document.getElementById('game').getBoundingClientRect(); return { ox: r.left, oy: r.top, w: r.width, h: r.height }; }")

    def pt(self, x, y):
        v = self.vp()
        return v['ox'] + (x + 0.5) * v['w'] / 640, v['oy'] + (y + 0.5) * v['h'] / 360

    # ── 조작(마우스) ──
    def move(self, x, y):
        px, py = self.pt(x, y)
        self.page.mouse.move(px, py)

    def click(self, x, y, wait=0.1):
        px, py = self.pt(x, y)
        self.page.mouse.move(px, py)
        time.sleep(0.03)
        self.page.mouse.down()
        time.sleep(0.03)
        self.page.mouse.up()
        time.sleep(wait)

    def drag_up(self, x, y, dy=-70, steps=8, wait=0.05):
        """손패 코인을 위로 끌어 던진다(마우스)."""
        px, py = self.pt(x, y)
        self.page.mouse.move(px, py)
        self.page.mouse.down()
        for i in range(1, steps + 1):
            qx, qy = self.pt(x, y + dy * i / steps)
            self.page.mouse.move(qx, qy)
            time.sleep(0.012)
        self.page.mouse.up()
        time.sleep(wait)

    def wait_idle(self, timeout=25, need_throw=True):
        t0 = time.time()
        while time.time() - t0 < timeout:
            s = self.state()
            if s is None:
                return False
            if s['screen'] != 'battle' and s['ending'] is False and not s['busy']:
                return True
            if s['canAct'] and not s['busy'] and not s['resolving']:
                return True
            time.sleep(0.08)
        return False

    def shot(self, name):
        self.page.screenshot(path=f'{OUT}/{name}.png')

    def crop(self, name, x, y, w, h, scale=4):
        """논리 좌표 영역을 scale 배로 확대해 저장(현재 프레임을 다시 그려서 캡처)."""
        import base64
        url = self.page.evaluate("""({x, y, w, h, scale}) => {
          const k = window.__tf.k2;
          const c = k.render();
          const out = document.createElement('canvas');
          out.width = w * scale; out.height = h * scale;
          const o = out.getContext('2d');
          o.imageSmoothingEnabled = false;
          o.drawImage(c, x, y, w, h, 0, 0, w * scale, h * scale);
          return out.toDataURL('image/png');
        }""", {'x': x, 'y': y, 'w': w, 'h': h, 'scale': scale})
        with open(f'{OUT}/{name}.png', 'wb') as f:
            f.write(base64.b64decode(url.split(',')[1]))
