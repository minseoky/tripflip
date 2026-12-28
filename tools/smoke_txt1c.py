"""TXT1c 캡처: 빈 플레이버 레이아웃 — 이벤트 3종·코인 상세·유물 카드·도감·상점·보상·지도 → out/txt1c/*.png.
사용: bash tools/txt1c_srv.sh start; docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/smoke_txt1c.py BASE=http://127.0.0.1:8290 [VP=pc|land] [ONLY=event,coin,...]"""
import json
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

OUT = '/w/out/txt1c' if os.path.isdir('/w') else os.path.abspath('out/txt1c')
os.makedirs(OUT, exist_ok=True)
qa2_lib.OUT = OUT
ONLY = set(filter(None, os.environ.get('ONLY', '').split(',')))
TAG = os.environ.get('VP', 'pc')
want = lambda n: not ONLY or n in ONLY  # noqa: E731

SETUP_JS = """
async ({kind, eventId, species, act, gold, seed, extra}) => {
  const tf = window.__tf; const ctx = tf.ctx;
  const V = await import('/src/shared/v2/index.js');
  const nav = await import('/src/client/nav.js');
  let { run } = V.createRun(ctx.contentV2, { seed: seed || 7, speciesId: species || 'SP_glim', dose: 0 });
  run = structuredClone(run);
  run.gold = gold ?? 300; run.act = act || 1;
  for (const id of extra || []) { const inst = 'k' + run.pouch.nextInst; run.pouch.cards.push({ inst, id, up: { H: 0, T: 0 }, merged: false }); run.pouch.nextInst += 1; }
  if (kind === 'reward') run = V.debugReward(ctx.contentV2, run, 'normal', null).run;
  else if (kind === 'node') {
    const node = run.map.nodes.find((n) => !n.visited && n.type !== 'boss');
    node.type = eventId ? 'event' : kind; node.event = eventId || null; node.encounter = null;
    run.map.start = [node.id]; run.nodeId = null;
    run = V.dispatchRun(ctx.contentV2, run, { type: 'selectNode', node: node.id }).run;
  } else if (kind === 'shop' || kind === 'rest') {
    const node = run.map.nodes.find((n) => !n.visited && n.type !== 'boss');
    node.type = kind; node.event = null; node.encounter = null;
    run.map.start = [node.id]; run.nodeId = null;
    run = V.dispatchRun(ctx.contentV2, run, { type: 'selectNode', node: node.id }).run;
  }
  ctx.state.commitRun(run);
  tf.scenes.go(kind === 'map' ? 'runMap' : nav.sceneForRunScreen(run.screen));
  return { ok: true, screen: run.screen, event: run.event ? run.event.id : null };
}
"""


def main():
    with sync_playwright() as p:
        q = Q(p, TAG)
        q.boot(rules='2')
        q.quiet()
        pg = q.page
        pg.evaluate("() => window.__tf.state.patchSettings({ tutorialHints: false })")
        report = {}

        def setup(**kw):
            r = pg.evaluate(SETUP_JS, kw)
            time.sleep(1.4)
            return r

        def widgets():
            return pg.evaluate("() => window.__tf.widgets().map(w => ({ l: w.label, x: w.x, y: w.y, w: w.w, h: w.h, d: !!w.disabled }))")

        def find_lore(tries=12):
            for _ in range(tries):
                r = [w for w in widgets() if w['l'] and '로어' in w['l']]
                if r:
                    return r
                time.sleep(0.4)
            return []

        if want('event'):
            for ev in ['EV_mirror_booth', 'EV_coin_well', 'EV_gacha_machine']:
                r = setup(kind='node', eventId=ev)
                report[ev] = r
                q.shot(f'event_{ev}_choose')
                # 선택지 줄은 라벨 없는 위젯 — 논리 좌표(첫 줄 y≈255, 줄 간격 32)로 누른다. 거울 부스는 2번째(면 강화, 결과문 없음)
                row = 1 if ev == 'EV_mirror_booth' else 0
                tap_y = 255 + 32 * row
                v = pg.evaluate("() => { const r = document.getElementById('game').getBoundingClientRect(); return { ox: r.left, oy: r.top, w: r.width, h: r.height }; }")
                def press(x, y, hover=0.8, after=1.2):
                    pg.mouse.move(v['ox'] + (x + 0.5) * v['w'] / 640, v['oy'] + (y + 0.5) * v['h'] / 360)
                    time.sleep(hover)
                    pg.mouse.down()
                    time.sleep(0.12)
                    pg.mouse.up()
                    time.sleep(after)
                press(320, tap_y)
                q.shot(f'event_{ev}_mid')
                if ev == 'EV_mirror_booth':  # 면 선택 화면 → 코인 하나 → 「앞면 강화」
                    press(90, 140, hover=0.5, after=0.8)
                    q.shot(f'event_{ev}_mid2')
                    press(573, 326, hover=0.5, after=1.5)
                time.sleep(5.0)
                q.shot(f'event_{ev}_result')
        if want('coin'):
            coins = json.loads(pg.evaluate("() => JSON.stringify(window.__tf.ctx.contentV2.listCoins({}).map(c => ({ id: c.id, f: !!c.flavor })))"))
            with_f = next(c['id'] for c in coins if c['f'] and c['id'].startswith('COM_'))
            no_f = next(c['id'] for c in coins if not c['f'] and c['id'].startswith('COM_'))
            report['coins'] = [with_f, no_f]
            setup(kind='map')
            for name, cid in (('flavor', with_f), ('noflavor', no_f)):
                q.push('coinDetail', {'coinId': cid}, wait=1.3)
                q.shot(f'coin_{name}_{cid}')
                q.pop()
        if want('relic'):
            setup(kind='map')
            relics = json.loads(pg.evaluate("() => JSON.stringify(window.__tf.ctx.contentV2.listRelics({}).map(r => ({ id: r.id, f: !!r.flavor })))"))
            nof = [r['id'] for r in relics if not r['f']][:1]
            wf = [r['id'] for r in relics if r['f'] and r['id'] != 'REL_lucky_antenna'][:1]
            for name, rid in (('noflavor', nof[0]), ('flavor', wf[0])):
                pg.evaluate("async ([rid]) => { const s = window.__tf.state; const run = structuredClone(s.run); if (!run.relics.includes(rid)) run.relics.push(rid); s.commitRun(run); }", [rid])
                q.push('relicView', {'tab': 'relic', 'select': 99}, wait=1.0)
                q.shot(f'relic_{name}_{rid}')
                q.pop()
        if want('codex'):
            pg.evaluate("() => { const tf = window.__tf; const c = tf.ctx.contentV2; tf.state.codex({ coins: c.listCoins({}).map(x => x.id), relics: c.listRelics({}).map(x => x.id), enemies: c.listEnemies({}).map(x => x.id) }); }")
            q.go('codex', wait=1.0)
            q.shot('codex_coins')
            def tap(x, y, wait=0.6):
                v = pg.evaluate("() => { const r = document.getElementById('game').getBoundingClientRect(); return { ox: r.left, oy: r.top, w: r.width, h: r.height }; }")
                pg.mouse.move(v['ox'] + (x + 0.5) * v['w'] / 640, v['oy'] + (y + 0.5) * v['h'] / 360)
                time.sleep(0.05)
                pg.mouse.down()
                pg.mouse.up()
                time.sleep(wait)
            tap(85, 48)
            tap(30, 130)
            q.shot('codex_relics')
            tap(194, 48)
            tap(30, 130)
            q.shot('codex_enemies_info')
            lore = find_lore()
            if lore:
                tap(lore[0]['x'] + 20, lore[0]['y'] + 8)
                q.shot('codex_enemies_lore')
            tap(194, 48)
            tap(60, 130)
            q.shot('codex_enemies_info2')
            lore = find_lore()
            if lore:
                tap(lore[0]['x'] + 20, lore[0]['y'] + 8)
                q.shot('codex_enemies_lore2')
        if want('shop'):
            setup(kind='shop')
            q.shot('shop')
        if want('reward'):
            setup(kind='reward')
            q.shot('reward')
        if want('map'):
            setup(kind='map')
            q.shot('map_intro')
            v = pg.evaluate("() => { const r = document.getElementById('game').getBoundingClientRect(); return { ox: r.left, oy: r.top, w: r.width, h: r.height }; }")
            pg.mouse.move(v['ox'] + 320 * v['w'] / 640, v['oy'] + 180 * v['h'] / 360)
            time.sleep(0.5)
            pg.mouse.down()
            pg.mouse.up()
            time.sleep(2.5)
            q.shot('map')
        print(json.dumps(report, ensure_ascii=False))
        print('errors', [e for e in q.errors if '404' not in e][:5])
        q.close()


main()
