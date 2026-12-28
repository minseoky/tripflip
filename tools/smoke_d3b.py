"""D3 런 화면 스모크: 상점(뒷골목 명함·저주 유물 해제)·보상(검은 봉투·전당표·보스 해제)·이벤트 7종·주머니 타이밍 필터·코인 상세·도감.
사용: docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/smoke_d3b.py BASE=http://127.0.0.1:8287 [VP=pc|land]"""
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import qa2_lib  # noqa: E402
from qa2_lib import Q, VPS  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

OUT = '/w/out/d3' if os.path.isdir('/w') else os.path.abspath('out/d3')
os.makedirs(OUT, exist_ok=True)
qa2_lib.OUT = OUT
checks = []


def check(name, ok, extra=''):
    checks.append((name, bool(ok)))
    print(('PASS ' if ok else 'FAIL ') + name + (f'  {extra}' if extra else ''), flush=True)


# 런 주입: 유물·저주 코인·골드를 갖춘 v2 런을 만들고 화면(상점·보상·이벤트)으로 보낸다.
SETUP_JS = """
async ({kind, seed, relics, curses, gold, event, rewardKind, reward, nodeKind}) => {
  const tf = window.__tf; const ctx = tf.ctx;
  const V = await import('/src/shared/v2/index.js');
  const R = await import('/src/shared/v2/run.js');
  const nav = await import('/src/client/nav.js');
  let { run } = V.createRun(ctx.contentV2, { seed, speciesId: 'SP_glim', dose: 0 });
  for (const r of relics || []) run = R.gainRelic(ctx.contentV2, run, r).run;
  run = structuredClone(run);
  run.gold = gold ?? 300;
  for (const id of curses || []) { const inst = 'k' + run.pouch.nextInst; run.pouch.cards.push({ inst, id, up: { H: 0, T: 0 }, merged: false }); run.pouch.nextInst += 1; }
  if (kind === 'reward') {
    const d = V.debugReward(ctx.contentV2, run, rewardKind || 'normal', reward || null);
    run = d.run;
  } else {
    const node = run.map.nodes.find((n) => !n.visited && n.type !== 'boss');
    node.type = nodeKind; node.event = event || null; node.encounter = null;
    run.map.start = [node.id]; run.nodeId = null;
    const r = V.dispatchRun(ctx.contentV2, run, { type: 'selectNode', node: node.id });
    run = r.run;
    if (event && run.event) run = { ...run, event: { ...run.event, id: event } };
  }
  ctx.state.commitRun(run);
  tf.scenes.go(nav.sceneForRunScreen(run.screen));
  return { ok: true, screen: run.screen, event: run.event ? run.event.id : null, shop: run.shop ? { dealer: run.shop.dealer || null, coins: run.shop.coins.length } : null, reward: run.reward ? { coins: run.reward.coins, relics: run.reward.relics, release: run.reward.release || null, auto: run.reward.relicAuto } : null };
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

    def setup(self, **kw):
        a = {'kind': 'node', 'seed': 11, 'relics': [], 'curses': [], 'gold': 300, 'event': None, 'rewardKind': None, 'reward': None, 'nodeKind': 'shop'}
        a.update(kw)
        r = self.page.evaluate(SETUP_JS, a)
        time.sleep(1.4)
        return r


def run(tag):
    with sync_playwright() as p:
        q = D(p, tag)
        q.boot(rules=None)
        q.quiet()
        # 상점: 뒷골목 명함 + 저주 코인/유물 보유
        r = q.setup(nodeKind='shop', relics=['REL_dealer_card', 'REL_lead_boots'], curses=['CUR_lead_slug', 'CUR_late_fee'])
        check(f'{tag} 상점 딜러 진열', r['shop'] and r['shop']['dealer'], str(r['shop']))
        q.shot('run_shop')
        q.at(207, 95)
        q.shot('run_shop_dealer_hover')
        q.at(277, 95)
        q.shot('run_shop_coin_hover')
        q.at(500, 235)
        q.shot('run_shop_svc_hover')
        q.tap(207, 95)
        q.tap(207, 95)
        q.shot('run_shop_dealer_taken')
        # 보상: 검은 봉투(저주 묶음)
        r = q.setup(kind='reward', relics=['REL_black_envelope'], rewardKind='normal')
        check(f'{tag} 보상 저주 묶음', r['reward'] and any(isinstance(c, dict) for c in r['reward']['coins']), str(r['reward']))
        q.shot('run_reward_envelope')
        q.at(220, 150)
        q.shot('run_reward_envelope_hover')
        # 보상: 전당표(정예) + 보스 해제
        r = q.setup(kind='reward', relics=['REL_pawn_ticket'], rewardKind='elite')
        q.shot('run_reward_pawn')
        r = q.setup(kind='reward', relics=['REL_pawn_ticket', 'REL_lead_boots', 'REL_dull_dial'], rewardKind='boss')
        check(f'{tag} 보스 해제 선택지', r['reward'] and r['reward']['release'], str(r['reward']))
        q.shot('run_reward_boss_release')
        q.at(540, 200)
        q.shot('run_reward_boss_release_hover')
        # 이벤트 7종
        for ev in ['EV_backalley_dealer', 'EV_overdue_notice', 'EV_curse_shrine', 'EV_ominous_gift', 'EV_curse_market', 'EV_debt_octopus', 'EV_hex_tattoo']:
            r = q.setup(nodeKind='event', event=ev, relics=['REL_hexed_compass', 'REL_lead_boots'], curses=['CUR_lead_slug', 'CUR_hot_coal', 'CUR_rust_lock'])
            check(f'{tag} 이벤트 {ev}', r['screen'] == 'event', str(r['event']))
            for _ in range(3):
                q.tap(320, 200, 0.3)
            q.shot(f'run_event_{ev}')
        # 주머니(저주 다수) + 타이밍 필터 + 코인 상세
        r = q.setup(nodeKind='shop', curses=['CUR_lead_slug', 'CUR_late_fee', 'CUR_ominous_clap', 'CUR_rust_lock', 'CUR_hot_coal', 'COM_curse_candle'])
        q.push('pouchView')
        q.shot('run_pouch')
        q.tap(560, 77)
        q.shot('run_pouch_timing')
        q.at(30 + 6 + 28, 100 + 30)
        q.shot('run_pouch_hover')
        q.pop()
        q.go('codex')
        q.shot('run_codex')
        q.close()
        if q.errors:
            print('ERRORS', q.errors[:6])
        check(f'{tag} 콘솔 오류 없음', not [e for e in q.errors if 'favicon' not in e and '404' not in e], str(q.errors[:3]))


if __name__ == '__main__':
    tag = os.environ.get('VP') or 'pc'
    run(tag)
    bad = [n for n, ok in checks if not ok]
    print('FAILED:', bad if bad else 'none')
    sys.exit(1 if bad else 0)
