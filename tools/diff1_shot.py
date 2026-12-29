"""DIFF1 캡처: 달아오름 의도가 붙은 적(막2~4)의 칩·툴팁·열기 상승 연출. out/diff1/<이름>_<WxH>.png
usage: docker run --rm --network host -v /home/agent/work/tripflip:/w -w /w lunch-pw:1 python3 tools/diff1_shot.py http://127.0.0.1:8349 pc|touch [이름,이름]
서버는 `bash tools/diff1_srv.sh start 8349 out/diff1/t_<변형>.json`(heatUp 켠 오버레이)로 띄운다. 작업 트리의 tuning.json 은 건드리지 않는다.
"""
import json
import os
import sys
import time
import traceback

sys.path.insert(0, '/w/tools' if os.path.isdir('/w') else 'tools')
from playwright.sync_api import sync_playwright  # noqa: E402
from fx41_lib import S, ROOT  # noqa: E402
import c1_lib as L  # noqa: E402

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://127.0.0.1:8349')
MODE = next((a for a in sys.argv[1:] if a in ('pc', 'touch')), 'pc')
ONLY = set((next((a for a in sys.argv[1:] if not a.startswith('http') and a not in ('pc', 'touch')), '')).split(',')) - {''}
OUT = f'{ROOT}/out/diff1'
os.makedirs(OUT, exist_ok=True)
RES = '1280x720' if MODE == 'pc' else '844x390'

# (이름, 막, 종류, 시드, 가까운 행, 보고 싶은 행동, 대상 적 id)
TARGETS = [
    ('a1_normal', 1, 'combat', 7, 2, None, None),
    ('a2_dune_colossus', 2, 'elite', 2, 7, 'stomp', 'EL_dune_colossus'),
    ('a2_sand_dealer', 2, 'boss', 1, 10, 'storm', 'BOSS_sand_dealer'),
    ('a3_choir_bass', 3, 'boss', 1, 10, 'low', 'BOSS_choir_static_bass'),
    ('a3_pit_boss', 3, 'elite', 2, 7, 'nudge', 'EL_pit_boss'),
    ('a4_house_tilt', 4, 'boss', 1, 3, 'tilt', 'BOSS_the_house'),
    ('a4_house_rake2', 4, 'boss', 1, 3, 'rake2', 'BOSS_the_house'),
]

START = """
async ({act, kind, row, seed, hp}) => {
  const tf = window.__tf; const ctx = tf.ctx;
  const rules = await import('/src/client/rules.js');
  const rm = await import('/src/shared/runmap.js');
  const c2 = ctx.contentV2; const v2 = await import('/src/shared/v2/index.js');
  let { run } = v2.createRun(c2, { seed, speciesId: 'SP_glim', dose: 0 });
  if (act > 1) { const gm = rm.generateMap(c2, { act, rngState: run.rng.map }); run = { ...run, act, map: gm.map, rng: { ...run.rng, map: gm.rngState } }; }
  if (hp) { run.hp = hp; run.maxHp = Math.max(run.maxHp || 0, hp); }
  const cands = run.map.nodes.filter((x) => x.type === kind).sort((a, b) => Math.abs(a.row - row) - Math.abs(b.row - row));
  const n = cands[0];
  if (!n) return { ok: false, why: 'no node ' + kind };
  run.map.start.push(n.id);
  const r = rules.dispatchRun(c2, run, { type: 'selectNode', node: n.id });
  if (r.run.screen !== 'battle') return { ok: false, why: 'screen ' + r.run.screen };
  ctx.state.commitRun(r.run);
  tf.scenes.go('battle', { events: r.battleEvents });
  return { ok: true, row: n.row, enemies: r.run.battle.enemies.map((e) => e.id) };
}
"""

MOVES_JS = "() => window.__tf.c1.S.run.battle.enemies.map((e) => ({ id: e.id, move: e.intent ? e.intent.move : null, hp: e.hp, alive: e.alive }))"
HEAT_JS = "() => window.__tf.c1.S.run.battle.player.heat"


def want(k):
    return not ONLY or k in ONLY


def main():
    touch = MODE == 'touch'
    with sync_playwright() as p:
        br = p.chromium.launch()
        vw, vh = (844, 390) if touch else (1280, 720)
        ctx = br.new_context(viewport={'width': vw, 'height': vh}, has_touch=touch, is_mobile=touch, bypass_csp=True)
        ctx.add_init_script('window.__tfStory = true')
        page = ctx.new_page()
        s = S(page, touch, BASE, OUT, MODE)
        s.boot()
        page.evaluate("() => window.__tf.state.patchSettings({ tutorialHints: false, tutorialDone: true, reduceFx: false, animSpeed: 1 })")
        c = L.C1(page)
        js = page.evaluate

        def shot(name, wait=0.3):
            time.sleep(wait)
            path = f'{OUT}/{name}_{RES}.png'
            page.screenshot(path=path)
            print('shot', path, flush=True)

        def start(act, kind, row, seed):
            js("() => { if (window.__tf.c1) { try { window.__tf.c1.thaw(); } catch (e) {} delete window.__tf.c1; } }")
            r = js(START, {'act': act, 'kind': kind, 'row': row, 'seed': seed, 'hp': 400})
            t0 = time.time()
            while time.time() - t0 < 15 and not js("() => !!(window.__tf.c1 && window.__tf.c1.S)"):
                time.sleep(0.05)
            js("() => { const c = window.__tf.c1; c.skip(); }")
            c.wait_ready(20)
            time.sleep(0.4)
            return r

        def pass_turn():
            """코인 한 장을 던지고 정산해 턴을 넘긴다(체력 400 이라 죽지 않는다)."""
            hand = c.rects()['hand']
            if hand:
                h = hand[0]
                js("(o) => window.__tf.c1.force(o)", {'face': 'H', 'bust': False, 'inst': h['inst']})
                js("(inst) => window.__tf.c1.throwCoin(inst, {})", h['inst'])
                c.wait_idle(30)
                time.sleep(0.2)
            js("() => window.__tf.c1.S.cashout()")
            c.wait_idle(60)
            time.sleep(0.3)

        for name, act, kind, seed, row, move, eid in TARGETS:
            if not want(name):
                continue
            try:
                r = start(act, kind, row, seed)
                print(name, r, flush=True)
                if not r.get('ok'):
                    continue
                for _ in range(8):
                    ms = js(MOVES_JS)
                    if move is None or any(m['id'] == eid and m['move'] == move for m in ms):
                        break
                    pass_turn()
                print(name, 'moves', json.dumps(js(MOVES_JS)), 'heat', js(HEAT_JS), flush=True)
                shot(f'{name}_intent', 0.6)
                # 칩 위 호버 툴팁(PC) — 첫 적의 의도 칩 위치를 hot 영역에서 찾는다
                if not touch:
                    pos = js("() => { const hs = window.__tf.c1.S.hot || []; const h = hs.find((x) => x.kind === 'intent'); return h ? { x: h.x + h.w / 2, y: h.y + h.h / 2 } : null; }")
                    print(name, 'chip', pos, flush=True)
                    if pos:
                        x, y = c.pt(pos['x'], pos['y'])
                        page.mouse.move(x, y)
                        time.sleep(0.5)
                        shot(f'{name}_tip', 0.2)
                        page.mouse.move(5, 5)
                # 정산해서 적 턴에 열기가 오르는 순간(연출 중간)
                if move is not None:
                    js("() => window.__tf.c1.freeze()")
                    js("() => window.__tf.c1.S.cashout()")
                    for k, n in enumerate((60, 40, 40)):
                        js("(n) => window.__tf.c1.step(n)", n)
                        shot(f'{name}_enemyturn{k}', 0.1)
                    js("() => window.__tf.c1.thaw()")
            except Exception:
                print('FAIL', name, flush=True)
                traceback.print_exc()
        print('errors', s.errs[:5], flush=True)
        br.close()


main()
