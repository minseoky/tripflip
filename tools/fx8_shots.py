"""FX8 캡처: 다중 적 전투에서 첫 적에게 표적 사건이 큐에 들어간 뒤 그 적이 죽은 상태로 카드가 뜨는 장면을 out/fx8/*.png 로 남긴다.
사용: docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/fx8_shots.py BASE=http://localhost:8258 [PREFIX=after]"""
import os
import sys
import time

for _a in sys.argv[1:]:
    if '=' in _a and not _a.startswith('http'):
        _k, _v = _a.split('=', 1)
        os.environ[_k] = _v
os.environ.setdefault('BASE', 'http://localhost:8258')
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import k6_lib  # noqa: E402
from k6_lib import K6  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

OUT = '/w/out/fx8' if os.path.isdir('/w') else os.path.abspath('out/fx8')
os.makedirs(OUT, exist_ok=True)
k6_lib.OUT = OUT
PREFIX = os.environ.get('PREFIX', 'after')

INJECT = """
async ({seed}) => {
  const tf = window.__tf; const ctx = tf.ctx;
  const rr = await import('/src/shared/run.js');
  const { run } = rr.createRun(ctx.content, { seed, speciesId: 'SP_zizi', dose: 0 });
  const n = run.map.nodes.find((x) => x.type === 'combat');
  run.map.start.push(n.id);
  const r = rr.dispatchRun(ctx.content, run, { type: 'selectNode', node: n.id });
  ctx.state.commitRun(r.run);
  tf.scenes.go('battle', { events: r.battleEvents });
  return r.run.battle ? r.run.battle.enemies.length : 0;
}
"""
# 표적 사건을 큐에 넣고, 대상(첫 적)이 연출을 거쳐 죽은 상태를 만든다(표시 모델·무대의 사망 처리와 같은 값).
KILL = """
async () => {
  const tf = window.__tf; const S = tf.k2.S; const ctx = tf.ctx;
  const cc = await import('/src/client/explain/concepts.js'); // 표적 카드만 남기고 나머지는 본 것으로(다른 카드가 먼저 뜨지 않게)
  ctx.state.patchSettings({ tutorialSeen: Object.fromEntries(cc.CONCEPTS.filter((c) => c.id !== 'stMarked').map((c) => [c.id, true])) });
  ctx.explain.clearQueue();
  const e0 = S.disp.enemies[0];
  ctx.explain.offerEvents([{ t: 'status', target: e0.instId, status: 'marked', delta: 2, value: 2 }], 0);
  e0.alive = false;
  const u = S.stage.unit(e0.instId); if (u) { u.gone = true; u.actor.dead = true; }
  return { dead: e0.instId, alive: S.disp.enemies.filter((e) => e.alive).map((e) => e.instId) };
}
"""

with sync_playwright() as p:
    for tag in ('pc', 'land'):
        q = K6(p, tag)
        q.boot()
        q.page.evaluate("() => window.__tf.state.patchSettings({ bgm: 0, sfx: 0, tutorialDone: true, tutorialHints: true, tutorialSeen: {} })")
        q.page.evaluate("""async () => { const cc = await import('/src/client/explain/concepts.js');
          window.__tf.state.patchSettings({ tutorialSeen: Object.fromEntries(cc.CONCEPTS.filter((c) => c.id !== 'stMarked').map((c) => [c.id, true])) }); }""")
        n = 0
        for seed in range(1, 40):
            n = q.page.evaluate(INJECT, {'seed': seed})
            if n >= 2:
                break
        print(tag, 'enemies', n, 'seed', seed, flush=True)
        time.sleep(2.5)
        print(q.page.evaluate(KILL), flush=True)
        for i in range(8):
            time.sleep(1.0)
            q.shot(f'{PREFIX}_{i}')
            if q.page.evaluate("() => window.__tf.ctx.explain.queued().length === 0"):
                pass
        print('errors', q.errors[:3], flush=True)
        q.close()
