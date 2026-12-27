"""QA2 공용: 뷰포트별 페이지 생성, 게스트 부팅, 임의 노드/막/종족 런 주입, 스크린샷.
사용 예는 tools/shots_qa2.py · tools/smoke_full.py."""
import os
import sys
import time

for _a in sys.argv[1:]:
    if '=' in _a and not _a.startswith('http'):
        _k, _v = _a.split('=', 1)
        os.environ[_k] = _v
BASE = os.environ.get('BASE', 'http://localhost:8236')
OUT = '/w/out/qa2' if os.path.isdir('/w') else os.path.abspath('out/qa2')
os.makedirs(OUT, exist_ok=True)

VPS = {'pc': (1280, 720, False), 'land': (844, 390, True), 'port': (390, 844, True)}

# 막 act·종족·노드 종류로 런을 만들어 해당 화면 씬으로 보낸다. 전투는 battle 씬으로, 그 밖은 routeRun.
INJECT_JS = """
async ({species, seed, act, kind, hp, pouch, relics, noGo, stats}) => {
  const tf = window.__tf; const ctx = tf.ctx;
  const rm = await import('/src/shared/runmap.js');
  const rr = await import('/src/shared/run.js');
  const flow = await import('/src/client/runscreens/flow.js');
  let { run } = rr.createRun(ctx.content, { seed, speciesId: species, dose: 0 });
  if (act > 1) { const gm = rm.generateMap(ctx.content, { act, rngState: run.rng.map }); run = { ...run, act, map: gm.map, rng: { ...run.rng, map: gm.rngState } }; }
  if (hp) run.hp = hp;
  if (stats) run = { ...run, stats: { ...run.stats, ...stats } };
  if (relics) { for (const r of relics) { const g = rr.gainRelic(ctx.content, run, r); run = g.run; } }
  if (kind === 'map') {
    ctx.state.commitRun(run);
    if (!noGo) tf.scenes.go('runMap');
    return { ok: true };
  }
  const n = run.map.nodes.find((x) => x.type === kind);
  if (!n) return { ok: false, why: 'no node ' + kind };
  run.map.start.push(n.id);
  const r = rr.dispatchRun(ctx.content, run, { type: 'selectNode', node: n.id });
  ctx.state.commitRun(r.run);
  if (r.run.screen === 'battle') { tf.scenes.go('battle', { events: r.battleEvents }); return { ok: true, screen: 'battle', enemies: r.run.battle.enemies.map((e) => e.id) }; }
  flow.routeRun(ctx, r.run);
  return { ok: true, screen: r.run.screen };
}
"""


class Q:
    def __init__(self, p, tag='pc', browser=None):
        w, h, mobile = VPS[tag]
        self.tag = tag
        self.browser = browser or p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required'])
        self.ctxb = self.browser.new_context(viewport={'width': w, 'height': h}, bypass_csp=True, is_mobile=mobile, has_touch=mobile, device_scale_factor=1)
        self.page = self.ctxb.new_page()
        self.errors = []
        self.external = []
        self.notfound = []
        self.page.on('pageerror', lambda e: self.errors.append(f'pageerror: {e}'))
        self.page.on('console', lambda m: self.errors.append(m.text) if m.type == 'error' else None)
        self.page.on('response', lambda r: self.notfound.append(r.url) if r.status == 404 else None)
        self.page.on('request', lambda r: self.external.append(r.url) if not r.url.startswith(BASE) and not r.url.startswith('data:') and not r.url.startswith('blob:') else None)
        self.page.on('dialog', lambda d: d.accept('잽'))

    def boot(self, url_extra='', guest=True, wait=1.0, rules='1'):
        """rules: '1'(기본 — v1 회귀 스모크는 예전 규칙으로 고정) | '2' | None(URL 에 규칙 인자 없음 = 실제 기본 경로)."""
        p = self.page
        if 'rules=' in url_extra:  # 호출자가 url_extra 로 규칙을 직접 주면 그것을 쓴다(searchParams.get 은 첫 값을 읽는다)
            rules = None
        p.goto(f'{BASE}/?debug=1' + (f'&rules={rules}' if rules else '') + url_extra)
        p.wait_for_function('() => window.__tfReady === true', timeout=30000)
        time.sleep(wait)
        if guest:
            self.click('시작하기')
            time.sleep(0.4)
            try:
                p.click('text=게스트로 시작', timeout=3000)
            except Exception:
                pass
            self.wait_scene('hub')
        return True

    def quiet(self, tutorial_done=True):
        self.page.evaluate("(td) => window.__tf.state.patchSettings({ bgm: 0, sfx: 0, tutorialDone: td, tutorialHints: false })", tutorial_done)

    def scene(self):
        return self.page.evaluate('() => window.__tf && window.__tf.scene()')

    def stack(self):
        return self.page.evaluate('() => window.__tf.scenes.stack().map(s => s.id || s)')

    def wait_scene(self, sid, timeout=8):
        t0 = time.time()
        while time.time() - t0 < timeout:
            if self.scene() == sid:
                return True
            time.sleep(0.1)
        return False

    def click(self, label, timeout=4):
        t0 = time.time()
        while time.time() - t0 < timeout:
            if self.page.evaluate('(l) => window.__tf.click(l)', label):
                time.sleep(0.3)
                return True
            time.sleep(0.1)
        return False

    def go(self, sid, params=None, wait=0.9):
        self.page.evaluate('([s, p]) => window.__tf.scenes.go(s, p)', [sid, params or {}])
        time.sleep(wait)

    def push(self, sid, params=None, wait=0.7):
        self.page.evaluate('([s, p]) => window.__tf.scenes.push(s, p)', [sid, params or {}])
        time.sleep(wait)

    def pop(self, wait=0.4):
        self.page.evaluate('() => window.__tf.scenes.pop()')
        time.sleep(wait)

    def inject(self, kind='map', act=1, species='SP_glim', seed=7, hp=None, relics=None, wait=1.2, stats=None):
        r = self.page.evaluate(INJECT_JS, {'species': species, 'seed': seed, 'act': act, 'kind': kind, 'hp': hp, 'pouch': None, 'relics': relics, 'noGo': False, 'stats': stats})
        time.sleep(wait)
        return r

    def shot(self, name):
        self.page.screenshot(path=f'{OUT}/{self.tag}_{name}.png')

    def close(self):
        try:
            self.ctxb.close()
        except Exception:
            pass
