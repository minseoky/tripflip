"""D4 직업 코인·전략 태그 화면 스모크: 보상·상점·주머니(분포 막대)·코인 상세·도감(전략 필터)·종족 선택 캡처 → out/d4/*.png.
사용: docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/smoke_d4.py BASE=http://127.0.0.1:8288 [VP=pc|land] [ONLY=reward,shop,...]"""
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
for a in sys.argv[1:]:
    if a.startswith('BASE='):
        os.environ['BASE'] = a[5:]
    if a.startswith('VP='):
        os.environ['VP'] = a[3:]
    if a.startswith('ONLY='):
        os.environ['ONLY'] = a[5:]
import qa2_lib  # noqa: E402
from qa2_lib import Q  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

OUT = '/w/out/d4' if os.path.isdir('/w') else os.path.abspath('out/d4')
os.makedirs(OUT, exist_ok=True)
qa2_lib.OUT = OUT
ONLY = set(filter(None, os.environ.get('ONLY', '').split(',')))
checks = []


def check(name, ok, extra=''):
    checks.append((name, bool(ok)))
    print(('PASS ' if ok else 'FAIL ') + name + (f'  {extra}' if extra else ''), flush=True)


def want(n):
    return not ONLY or n in ONLY


# 런 주입: 종족·추가 코인(덱 방향 만들기)·골드로 v2 런을 만들고 보상/상점 화면으로 보낸다.
SETUP_JS = """
async ({kind, seed, species, extra, gold, rewardKind, nodeKind, act}) => {
  const tf = window.__tf; const ctx = tf.ctx;
  const V = await import('/src/shared/v2/index.js');
  const nav = await import('/src/client/nav.js');
  let { run } = V.createRun(ctx.contentV2, { seed, speciesId: species, dose: 0 });
  run = structuredClone(run);
  run.gold = gold ?? 300;
  run.act = act || 1;
  for (const id of extra || []) { const inst = 'k' + run.pouch.nextInst; run.pouch.cards.push({ inst, id, up: { H: 0, T: 0 }, merged: false }); run.pouch.nextInst += 1; }
  if (kind === 'reward') {
    run = V.debugReward(ctx.contentV2, run, rewardKind || 'normal', null).run;
  } else if (kind === 'node') {
    const node = run.map.nodes.find((n) => !n.visited && n.type !== 'boss');
    node.type = nodeKind; node.event = null; node.encounter = null;
    run.map.start = [node.id]; run.nodeId = null;
    run = V.dispatchRun(ctx.contentV2, run, { type: 'selectNode', node: node.id }).run;
  }
  ctx.state.commitRun(run);
  if (kind !== 'none') tf.scenes.go(nav.sceneForRunScreen(run.screen));
  return { ok: true, screen: run.screen, coins: run.reward ? run.reward.coins : (run.shop ? run.shop.coins.map((c) => c.id) : null), marks: run.reward ? run.reward.coinMarks : (run.shop ? run.shop.coins.map((c) => c.mark) : null) };
}
"""


class D(Q):
    def at(self, x, y, wait=0.5):
        v = self.page.evaluate("() => { const r = document.getElementById('game').getBoundingClientRect(); return { ox: r.left, oy: r.top, w: r.width, h: r.height }; }")
        self.page.mouse.move(v['ox'] + (x + 0.5) * v['w'] / 640, v['oy'] + (y + 0.5) * v['h'] / 360)
        time.sleep(wait)

    def tap(self, x, y, wait=0.4):
        v = self.page.evaluate("() => { const r = document.getElementById('game').getBoundingClientRect(); return { ox: r.left, oy: r.top, w: r.width, h: r.height }; }")
        px, py = v['ox'] + (x + 0.5) * v['w'] / 640, v['oy'] + (y + 0.5) * v['h'] / 360
        self.page.mouse.move(px, py)
        self.page.mouse.down()
        self.page.mouse.up()
        time.sleep(wait)

    def clip(self, name, x, y, w, h):
        """논리 좌표(640×360) 영역만 캔버스 해상도 그대로 잘라 저장."""
        v = self.page.evaluate("() => { const r = document.getElementById('game').getBoundingClientRect(); return { ox: r.left, oy: r.top, w: r.width, h: r.height }; }")
        k = v['w'] / 640
        self.page.screenshot(path=f'{OUT}/{self.tag}_{name}.png', clip={'x': v['ox'] + x * k, 'y': v['oy'] + y * k, 'width': w * k, 'height': h * k})

    def setup(self, **kw):
        a = {'kind': 'reward', 'seed': 11, 'species': 'SP_moog', 'extra': [], 'gold': 300, 'rewardKind': 'normal', 'nodeKind': 'shop', 'act': 1}
        a.update(kw)
        r = self.page.evaluate(SETUP_JS, a)
        time.sleep(1.5)
        return r


HEAT = ['MOG_fireworks', 'MOG_sauna', 'MOG_hot_stone', 'COM_match_box', 'UNC_kiln', 'MOG_spore_cloud', 'COM_glitter_bomb', 'UNC_thermostat']


def run(tag):
    with sync_playwright() as p:
        q = D(p, tag)
        q.boot(rules='2')
        q.quiet()
        if want('reward'):
            for seed in (11, 12, 13):
                r = q.setup(kind='reward', seed=seed, species='SP_moog', extra=HEAT, act=2)
                check(f'{tag} 보상 seed{seed} 마커 길이', r['marks'] is not None and len(r['marks']) == len(r['coins']), str(r))
                q.shot(f'reward_s{seed}')
                q.clip(f'reward_s{seed}_chips', 20, 236, 420, 70)
            q.at(110, 230)
            q.shot('reward_hover_a')
            q.at(220, 230)
            q.shot('reward_hover_b')
            q.at(150, 88)
            q.shot('reward_help_tip')
            q.setup(kind='reward', seed=21, species='SP_glim')
            q.shot('reward_glim_start')
        if want('shop'):
            r = q.setup(kind='node', nodeKind='shop', seed=5, species='SP_carapace', extra=['CAR_shell_slam', 'CAR_spike_curl', 'UNC_bank_vault', 'COM_rubber_wall', 'CAR_barnacle', 'UNC_porcupine'], act=2)
            check(f'{tag} 상점 mark 필드', r['marks'] is not None and all(isinstance(m, bool) for m in r['marks']), str(r))
            q.shot('shop')
            q.at(207, 95)
            q.shot('shop_hover')
            q.at(347, 95)
            q.shot('shop_hover2')
        if want('pouch'):
            q.setup(kind='node', nodeKind='shop', species='SP_moog', extra=HEAT)
            q.push('pouchView')
            q.shot('pouch_heat')
            q.at(30 + 6 + 28, 100 + 30)
            q.shot('pouch_hover')
            q.pop()
            q.setup(kind='node', nodeKind='shop', species='SP_null', extra=['CUR_lead_slug', 'CUR_hot_coal', 'COM_curse_candle', 'NUL_shadow_haggle', 'UNC_hex_doll'])
            q.push('pouchView')
            q.shot('pouch_curse')
            q.pop()
            q.setup(kind='node', nodeKind='shop', species='SP_glim')
            q.push('pouchView')
            q.shot('pouch_start')
            q.pop()
        if want('detail'):
            q.setup(kind='none', species='SP_glim')
            for cid in ('GLM_star_string', 'MOG_coal_glove', 'COM_pocket_sun'):
                q.push('coinDetail', {'coinId': cid})
                q.shot(f'detail_{cid}')
                q.pop()
        if want('codex'):
            q.go('codex')
            q.shot('codex')
            q.clip('codex_filters', 12, 90, 392, 20)
            q.tap(30, 176, 0.6)
            q.shot('codex_job_detail')
            q.tap(12 + 17 * 2, 98)  # 첫 태그 칩(열기)
            q.shot('codex_filter_heat')
            q.tap(380, 98)
            q.shot('codex_filter_job')
        if want('species'):
            q.go('speciesSelect')
            q.shot('species_glim')
            for i in (1, 2, 3, 4, 5):
                q.tap(10 + i * 104 + 50, 80, 0.7)
                q.shot(f'species_{i}')
            q.at(300, 218, 0.7)
            q.shot('species_job_hover')
        q.close()
        bad = [e for e in q.errors if 'favicon' not in e and '404' not in e]
        check(f'{tag} 콘솔 오류 없음', not bad, str(bad[:3]))


if __name__ == '__main__':
    tag = os.environ.get('VP') or 'pc'
    run(tag)
    bad = [n for n, ok in checks if not ok]
    print('FAILED:', bad if bad else 'none')
    sys.exit(1 if bad else 0)
