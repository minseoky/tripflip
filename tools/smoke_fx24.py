"""FX24 스모크: 보상 직후 문구(고름/재진입/건너뜀) · 지도 보스 체력(도즈 보정) · 복합 의도 칩 → out/fx24/*.png.
사용: docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/smoke_fx24.py BASE=http://127.0.0.1:8289 [VP=pc|land]"""
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
for a in sys.argv[1:]:
    if a.startswith('BASE='):
        os.environ['BASE'] = a[5:]
    if a.startswith('VP='):
        os.environ['VP'] = a[3:]
import qa2_lib  # noqa: E402
from qa2_lib import Q  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

OUT = '/w/out/fx24' if os.path.isdir('/w') else os.path.abspath('out/fx24')
os.makedirs(OUT, exist_ok=True)
qa2_lib.OUT = OUT
checks = []


def check(name, ok, extra=''):
    checks.append((name, bool(ok)))
    print(('PASS ' if ok else 'FAIL ') + name + (f'  {extra}' if extra else ''), flush=True)


REWARD_JS = """
async ({kind, seed, dose}) => {
  const tf = window.__tf; const ctx = tf.ctx;
  const V = await import('/src/shared/v2/index.js');
  const nav = await import('/src/client/nav.js');
  let { run } = V.createRun(ctx.contentV2, { seed, speciesId: 'SP_glim', dose });
  run = V.debugReward(ctx.contentV2, structuredClone(run), kind, null).run;
  ctx.state.commitRun(run);
  tf.scenes.go(nav.sceneForRunScreen(run.screen));
  return { coins: run.reward.coins };
}
"""
ACT_JS = """
async (action) => {
  const tf = window.__tf; const ctx = tf.ctx;
  const V = await import('/src/shared/v2/index.js');
  const nav = await import('/src/client/nav.js');
  const run = V.dispatchRun(ctx.contentV2, structuredClone(ctx.state.run), action).run;
  ctx.state.commitRun(run);
  tf.scenes.go(nav.sceneForRunScreen(run.screen));
  return run.reward ? run.reward.coinResult : null;
}
"""
MAP_JS = """
async ({dose, species}) => {
  const tf = window.__tf; const ctx = tf.ctx;
  const V = await import('/src/shared/v2/index.js');
  const nav = await import('/src/client/nav.js');
  const { run } = V.createRun(ctx.contentV2, { seed: 7, speciesId: species, dose });
  ctx.state.commitRun(run);
  tf.scenes.go(nav.sceneForRunScreen(run.screen));
  return { boss: run.map.bossId, shown: V.runEnemyMaxHp(ctx.contentV2, dose, run.map.bossId), def: ctx.contentV2.getEnemy(run.map.bossId).hp };
}
"""
BATTLE_JS = """
async ({ids, moves}) => {
  const tf = window.__tf; const ctx = tf.ctx;
  const V = await import('/src/shared/v2/index.js');
  const nav = await import('/src/client/nav.js');
  let { run } = V.createRun(ctx.contentV2, { seed: 7, speciesId: 'SP_glim', dose: 0 });
  run = structuredClone(run);
  const node = run.map.nodes.find((n) => !n.visited && n.type !== 'boss');
  node.type = 'combat'; node.event = null; node.encounter = ids;
  run.map.start = [node.id]; run.nodeId = null;
  run = V.dispatchRun(ctx.contentV2, run, { type: 'selectNode', node: node.id }).run;
  run.battle.enemies.forEach((e, i) => { e.intent = { move: moves[i] }; });
  ctx.state.commitRun(run);
  tf.scenes.go(nav.sceneForRunScreen(run.screen));
  return { screen: run.screen };
}
"""


class F(Q):
    def at(self, x, y, wait=0.5):
        v = self.page.evaluate("() => { const r = document.getElementById('game').getBoundingClientRect(); return { ox: r.left, oy: r.top, w: r.width, h: r.height }; }")
        self.page.mouse.move(v['ox'] + (x + 0.5) * v['w'] / 640, v['oy'] + (y + 0.5) * v['h'] / 360)
        time.sleep(wait)

    def tap(self, x, y, wait=0.6):
        v = self.page.evaluate("() => { const r = document.getElementById('game').getBoundingClientRect(); return { ox: r.left, oy: r.top, w: r.width, h: r.height }; }")
        px, py = v['ox'] + (x + 0.5) * v['w'] / 640, v['oy'] + (y + 0.5) * v['h'] / 360
        self.page.mouse.move(px, py)
        self.page.mouse.down()
        self.page.mouse.up()
        time.sleep(wait)


def run(tag):
    with sync_playwright() as p:
        q = F(p, tag)
        q.boot(rules='2')
        q.quiet()
        # 1) 보상: 고른 직후 → 재진입 → (건너뛰기 경로)
        r = q.page.evaluate(REWARD_JS, {'kind': 'normal', 'seed': 5, 'dose': 0})
        time.sleep(1.5)
        q.shot('reward_choose')
        res = q.page.evaluate(ACT_JS, {'type': 'takeCoin', 'index': 1})
        time.sleep(1.5)
        check(f'{tag} 고른 기록 picked', res and res.get('result') == 'picked', str(res))
        q.shot('reward_after_pick_reenter')  # 재진입 장면(옛 버그 재현 경로)
        q.page.evaluate(REWARD_JS, {'kind': 'normal', 'seed': 6, 'dose': 0})
        time.sleep(1.2)
        res = q.page.evaluate(ACT_JS, {'type': 'skipCoins'})
        time.sleep(1.5)
        check(f'{tag} 건너뜀 기록 skipped', res and res.get('result') == 'skipped', str(res))
        q.shot('reward_after_skip')
        # 2) 지도: 보스 체력(도즈 0 / 도즈 5 보정)
        for dose in (0, 5):
            m = q.page.evaluate(MAP_JS, {'dose': dose, 'species': 'SP_glim'})
            time.sleep(1.5)
            check(f'{tag} 지도 보스 체력 도즈{dose}: 표시 {m["shown"]} (정의 {m["def"]})', m['shown'] != m['def'], str(m))
            q.tap(320, 180, 1.2)  # 막 소개 오버레이 닫기
            q.shot(f'map_boss_dose{dose}')
        # 3) 복합 의도 칩
        q.page.evaluate(BATTLE_JS, {'ids': ['EN_spore_puff'], 'moves': ['puff']})
        time.sleep(3.0)
        q.shot('intent_puff')
        q.page.evaluate(BATTLE_JS, {'ids': ['EN_hex_slug', 'EN_sand_scorp', 'EN_lantern_jelly'], 'moves': ['bless', 'sting', 'shine']})
        time.sleep(3.0)
        q.shot('intent_three')
        q.close()
        bad = [e for e in q.errors if 'favicon' not in e and '404' not in e]
        check(f'{tag} 콘솔 오류 없음', not bad, str(bad[:3]))


if __name__ == '__main__':
    tag = os.environ.get('VP') or 'pc'
    run(tag)
    bad = [n for n, ok in checks if not ok]
    print('FAILED:', bad if bad else 'none')
    sys.exit(1 if bad else 0)
