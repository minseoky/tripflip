"""UIQ7 전 화면 캡처(uiq0_shots 사본). out/uiq7/<PFX>_<화면>_<조건>_<WxH>.png
usage: docker run --rm --network host -v /home/agent/work/tripflip:/w -w /w lunch-pw:1 python3 tools/uiq7_shots.py http://127.0.0.1:8348 pc|touch [only,names]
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

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://127.0.0.1:8340')
MODE = next((a for a in sys.argv[1:] if a in ('pc', 'touch')), 'pc')
ONLY = set((next((a for a in sys.argv[1:] if not a.startswith('http') and a not in ('pc', 'touch')), '')).split(',')) - {''}
PFX = os.environ.get('UIQ7_PFX', 'after')
OUT = f'{ROOT}/out/uiq7'
os.makedirs(OUT, exist_ok=True)
RES = '1280x720' if MODE == 'pc' else '844x390'

START = """
async ({act, kind, row, seed, hp, pouch, species}) => {
  const tf = window.__tf; const ctx = tf.ctx;
  const rules = await import('/src/client/rules.js');
  const rm = await import('/src/shared/runmap.js');
  const c2 = ctx.contentV2; const v2 = await import('/src/shared/v2/index.js');
  let { run } = v2.createRun(c2, { seed, speciesId: species || 'SP_glim', dose: 0 });
  if (act > 1) { const gm = rm.generateMap(c2, { act, rngState: run.rng.map }); run = { ...run, act, map: gm.map, rng: { ...run.rng, map: gm.rngState } }; }
  if (pouch) run.pouch = { ...run.pouch, cards: pouch.map((id, i) => ({ inst: 'k' + (i + 1), id, up: { H: 0, T: 0 }, merged: false })), nextInst: pouch.length + 1 };
  if (hp) run.hp = hp;
  const want = kind;
  const cands = run.map.nodes.filter((x) => x.type === want).sort((a, b) => Math.abs(a.row - row) - Math.abs(b.row - row));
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

MAP_JS = """
async ({act, steps, seed}) => {
  const tf = window.__tf; const ctx = tf.ctx;
  const rm = await import('/src/shared/runmap.js');
  const v2 = await import('/src/shared/v2/index.js');
  const nav = await import('/src/client/nav.js');
  const c2 = ctx.contentV2;
  let { run } = v2.createRun(c2, { seed: seed || 7, speciesId: 'SP_glim', dose: 0 });
  if (act > 1) { const gm = rm.generateMap(c2, { act, rngState: run.rng.map }); run = { ...run, act, map: gm.map, rng: { ...run.rng, map: gm.rngState } }; }
  run = structuredClone(run);
  let cur = null; const vis = [];
  for (let i = 0; i < steps; i++) {
    const id = cur ? run.map.nodes.find((n) => n.id === cur).next[0] : run.map.start[0];
    if (!id || id === 'boss') break;
    const n = run.map.nodes.find((x) => x.id === id); n.visited = true; vis.push(id); cur = id;
  }
  run.visitedNodes = vis; run.nodeId = cur; run.screen = 'map';
  ctx.state.commitRun(run);
  tf.scenes.go(nav.sceneForRunScreen(run.screen));
  return { cur, rows: run.map.rows, vis };
}
"""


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
            path = f'{OUT}/{PFX}_{name}_{RES}.png'
            page.screenshot(path=path)
            print('shot', path, flush=True)

        def section(name, fn):
            if not want(name):
                return
            try:
                fn()
            except Exception:
                print('SECTION FAIL', name, flush=True)
                traceback.print_exc()
                try:
                    js("() => { const c = window.__tf.c1; if (c) { try { c.thaw(); } catch (e) {} } }")
                except Exception:
                    pass

        def start(act=1, kind='combat', row=2, seed=7, hp=None, pouch=None, species=None):
            js("() => { if (window.__tf.c1) { try { window.__tf.c1.thaw(); } catch (e) {} delete window.__tf.c1; } }")
            r = js(START, {'act': act, 'kind': kind, 'row': row, 'seed': seed, 'hp': hp, 'pouch': pouch, 'species': species})
            t0 = time.time()
            while time.time() - t0 < 15 and not js("() => !!(window.__tf.c1 && window.__tf.c1.S)"):
                time.sleep(0.05)
            return r

        def settle():
            js("() => { const c = window.__tf.c1; c.skip(); }")
            c.wait_ready(20)
            time.sleep(0.4)

        def step(n):
            js("(n) => { const c = window.__tf.c1; c.freeze(); c.step(n); }", n)

        def thaw():
            js("() => { const c = window.__tf.c1; if (c) c.thaw(); }")

        def place(n=2, faces=('H', 'H')):
            """손패 n 장을 판 위에 올린다(강제 앞면)."""
            for i in range(n):
                hand = c.rects()['hand']
                if not hand:
                    break
                h = hand[0]
                js("(o) => window.__tf.c1.force(o)", {'face': faces[i % len(faces)], 'bust': False, 'inst': h['inst']})
                js("(inst) => window.__tf.c1.throwCoin(inst, {})", h['inst'])
                c.wait_idle(30)
                time.sleep(0.2)

        # ───────── 메타 화면 ─────────
        def hub():
            js("() => window.__tf.scenes.go('hub')")
            shot('hub_idle', 1.0)
            if not touch:
                s.move(96, 150)
                shot('hub_hover', 0.4)

        def species():
            js("() => window.__tf.scenes.go('speciesSelect')")
            shot('species_idle', 0.9)
            s.click(166, 76)
            shot('species_second', 0.5)

        def maps():
            for act, steps in ((1, 0), (1, 4), (2, 3), (3, 5), (4, 2)):
                r = js(MAP_JS, {'act': act, 'steps': steps})
                time.sleep(1.0)
                shot(f'map_act{act}_intro', 0.2)
                s.click(320, 40, 1.0)
                time.sleep(0.6)
                shot(f'map_act{act}_s{steps}', 0.3)
                print('map', act, r, flush=True)

        def battles():
            # 1막 일반: 열기 0 / 중(4) / 고(8) / 터짐 / 정산 / 승리
            start(act=1, kind='combat', row=2)
            step(14)
            shot('battle_a1_normal_entry_t14')
            thaw()
            settle()
            shot('battle_a1_normal_heat0')
            place(2)
            js("() => window.__tf.c1.setHeat(4)")
            js("() => window.__tf.c1.S.refreshPreview()")
            time.sleep(0.5)
            shot('battle_a1_normal_heat4')
            if not touch:
                s.move(45, 150, 0.6)
                shot('battle_a1_normal_heat4_gaugehover')
                s.move(5, 5, 0.2)
            js("() => window.__tf.c1.setHeat(8)")
            js("() => window.__tf.c1.S.refreshPreview()")
            time.sleep(0.5)
            shot('battle_a1_normal_heat8')
            # 토스 비행 순간(일반 tier)
            hand = c.rects()['hand']
            if hand:
                js("(o) => window.__tf.c1.force(o)", {'face': 'H', 'bust': False, 'inst': hand[0]['inst']})
                js("(inst) => window.__tf.c1.throwCoin(inst, {})", hand[0]['inst'])
                land = js("() => { const f = [...window.__tf.c1.S.flights.values()][0]; return f ? f.land : 30; }")
                step(max(1, land - 10))
                shot('battle_a1_normal_toss_air')
                step(34)
                shot('battle_a1_normal_toss_land')
                thaw()
                c.wait_idle(30)
            # 정산(열기 8, 코인 3)
            js("() => window.__tf.c1.S.cashout()")
            step(28)
            shot('battle_a1_normal_settle_t28')
            step(30)
            shot('battle_a1_normal_settle_t58')
            thaw()
            c.wait_idle(40)
            time.sleep(0.5)
            shot('battle_a1_normal_after_settle')
            # 터짐
            start(act=1, kind='combat', row=2)
            settle()
            place(2)
            js("() => window.__tf.c1.setHeat(6)")
            hand = c.rects()['hand']
            js("(o) => window.__tf.c1.force(o)", {'face': 'H', 'bust': True, 'inst': hand[0]['inst']})
            js("(inst) => window.__tf.c1.throwCoin(inst, {})", hand[0]['inst'])
            land = js("() => { const f = [...window.__tf.c1.S.flights.values()][0]; return f ? f.land : 30; }")
            step(land + 26)
            shot('battle_a1_normal_bust_t26')
            step(30)
            shot('battle_a1_normal_bust_t56')
            step(80)
            shot('battle_a1_normal_bust_after')
            thaw()
            c.wait_idle(40)
            # 승리 → 보상 코인
            start(act=1, kind='combat', row=2)
            settle()
            place(1)
            js("() => { const c = window.__tf.c1; const S = c.S; S.run.battle.enemies.forEach((e) => { e.hp = 1; }); S.disp.enemies.forEach((e) => { e.hp = 1; }); S.cashout(); }")
            step(50)
            shot('battle_a1_normal_kill_t50')
            step(40)
            shot('battle_a1_normal_kill_t90')
            thaw()
            time.sleep(4.0)
            shot('reward_coin_idle', 0.5)
            if not touch:
                cells = page.evaluate("() => { const c = window.__tf.scenes.current(); return c && c.scene.debugCells ? c.scene.debugCells() : []; }")
                if cells:
                    s.move(cells[0]['x'], cells[0]['y'], 0.7)
                    shot('reward_coin_hover')
                    s.move(5, 5, 0.2)
            # 패배: 체력 1, 빈 판 정산 → 적 턴에 사망
            start(act=1, kind='combat', row=2, hp=1)
            settle()
            js("() => window.__tf.c1.S.cashout()")
            step(60)
            shot('battle_a1_normal_enemyturn_t60')
            step(40)
            shot('battle_a1_normal_enemyturn_t100')
            thaw()
            time.sleep(6.0)
            shot('result_defeat_main', 0.5)
            for _ in range(3):
                s.click(320, 200, 0.5)
            shot('result_defeat_after', 0.8)

        def battles_acts():
            for act in (2, 3, 4):
                r = start(act=act, kind='combat', row=2)
                print('act', act, r, flush=True)
                if not r.get('ok'):
                    continue
                settle()
                shot(f'battle_a{act}_normal_heat0')
                place(2)
                js("() => window.__tf.c1.setHeat(5)")
                js("() => window.__tf.c1.S.refreshPreview()")
                time.sleep(0.4)
                shot(f'battle_a{act}_normal_heat5')
            for act in (1, 3):
                r = start(act=act, kind='elite', row=4)
                print('elite', act, r, flush=True)
                if not r.get('ok'):
                    continue
                step(30)
                shot(f'battle_a{act}_elite_entry_t30')
                thaw()
                settle()
                shot(f'battle_a{act}_elite_heat0')

        def bosses():
            for act in (1, 2, 3, 4):
                r = start(act=act, kind='boss', row=8)
                print('boss', act, r, flush=True)
                if not r.get('ok'):
                    continue
                step(20)
                shot(f'battle_a{act}_boss_entry_t20')
                step(40)
                shot(f'battle_a{act}_boss_entry_t60')
                thaw()
                settle()
                shot(f'battle_a{act}_boss_heat0')
                place(2)
                js("() => window.__tf.c1.setHeat(7)")
                js("() => window.__tf.c1.S.refreshPreview()")
                time.sleep(0.4)
                shot(f'battle_a{act}_boss_heat7')
                # 보스 공격 턴
                js("() => window.__tf.c1.S.cashout()")
                step(90)
                shot(f'battle_a{act}_boss_attack_t90')
                thaw()
                c.wait_idle(40)
            # 보스 격파
            r = start(act=1, kind='boss', row=8)
            settle()
            place(1)
            js("() => { const c = window.__tf.c1; const S = c.S; S.run.battle.enemies.forEach((e) => { e.hp = 1; }); S.disp.enemies.forEach((e) => { e.hp = 1; }); S.cashout(); }")
            step(50)
            shot('battle_a1_boss_kill_t50')
            step(40)
            shot('battle_a1_boss_kill_t90')
            thaw()
            time.sleep(4.5)
            shot('reward_boss_idle', 0.5)

        def reward_coin():
            s.js("await __ua.node('combat', {}); __ua.tf().autoWin(); await __ua.sleep(2200);")
            shot('reward_coin_idle', 0.6)
            if not touch:
                cells = page.evaluate("() => { const c = window.__tf.scenes.current(); return c && c.scene.debugCells ? c.scene.debugCells() : []; }")
                if cells:
                    s.move(cells[0]['x'], cells[0]['y'], 0.7)
                    shot('reward_coin_hover')
                    s.move(5, 5, 0.2)

        def reward_relic():
            s.js("await __ua.node('elite', {}); __ua.tf().autoWin(); await __ua.sleep(1500);")
            shot('reward_relic_idle', 0.6)
            if not touch:
                w = [x for x in s.widgets() if x['l'] and '건너' not in x['l']]
                print('reward widgets', w[:8], flush=True)
                s.move(470, 120, 0.7)
                shot('reward_relic_hover')
                s.move(5, 5, 0.2)

        def shop():
            s.js("await __ua.node('shop', {gold: 400}); await __ua.sleep(900);")
            shot('shop_idle', 0.4)
            s.click(207, 96)
            shot('shop_selected', 0.4)
            if not touch:
                s.move(207, 96, 0.7)
                shot('shop_hover')

        def rest():
            s.js("await __ua.node('rest', {hp: 20}); await __ua.sleep(800);")
            shot('rest_hurt', 0.4)
            s.wclick('면 강화') or s.click(450, 290)
            time.sleep(0.9)
            shot('rest_upgrade_pick', 0.3)
            s.js("__ua.tf().scenes.go('hub'); await __ua.sleep(300);")

        def event():
            ids = page.evaluate("() => { const c = window.__tf.ctx.contentV2; return c.listEvents ? c.listEvents().map((e) => e.id).slice(0, 6) : []; }")
            print('events', ids, flush=True)
            eid = ids[0] if ids else 'EV_cactus_duel'
            s.js(f"await __ua.event('{eid}', null, {{}}); await __ua.sleep(900);")
            shot('event_idle', 0.4)
            s.js(f"await __ua.event('{eid}', 0, {{}}); await __ua.sleep(1200);")
            shot('event_result', 0.4)


        def evpick():
            s.js("await __ua.event('EV_coin_well', 0, {}); await __ua.sleep(1200);")
            shot('evpick_idle', 0.4)
            s.click(160, 140, 0.6)
            shot('evpick_selected', 0.4)
            s.click(240, 140, 0.6)
            shot('evpick_selected2', 0.4)
            s.js("__ua.tf().scenes.go('hub'); await __ua.sleep(300);")
            for eid, ch in (('EV_forge_of_faces', 1), ('EV_forge_of_faces', 0), ('EV_forge_of_faces', 2)):
                try:
                    s.js(f"await __ua.event('{eid}', {ch}, {{}}); await __ua.sleep(1200);")
                except Exception as e:  # noqa: BLE001
                    print('evpick skip', eid, ch, e, flush=True)
                    continue
                shot(f'evpick_{eid}_{ch}_idle', 0.4)
                s.click(160, 140, 0.6)
                shot(f'evpick_{eid}_{ch}_sel', 0.4)
                s.click(160, 140, 0.6)
                shot(f'evpick_{eid}_{ch}_sel2', 0.4)
                s.js("__ua.tf().scenes.go('hub'); await __ua.sleep(300);")

        def evbig():
            ids = page.evaluate("() => window.__tf.ctx.contentV2.listCoins().filter((c) => c.rarity !== 'curse').map((c) => c.id).slice(0, 26)")
            ids = (ids + ids)[:int(os.environ.get('UIQ7_BIG', '40'))]
            for eid, ch, tag in (('EV_forge_of_faces', 0, 'face'), ('EV_forge_of_faces', 1, 'merge'), ('EV_coin_well', 0, 'remove')):
                s.js(f"await __ua.event('{eid}', {ch}, {{gold: 200, pouch: {json.dumps(ids)}}}); await __ua.sleep(1200);")
                shot(f'evbig_{tag}_idle', 0.4)
                s.click(160, 140, 0.6)
                s.click(160, 140, 0.6)
                shot(f'evbig_{tag}_sel', 0.4)
                s.js("__ua.tf().scenes.go('hub'); await __ua.sleep(300);")

        def evres():
            for eid in ('EV_lost_tourist', 'EV_coin_collector', 'EV_bad_trip_memory', 'EV_jelly_wedding'):
                s.js(f"await __ua.event('{eid}', null, {{}}); await __ua.sleep(1200);")
                shot(f'evidle_{eid}', 0.5)
                s.js("__ua.tf().scenes.go('hub'); await __ua.sleep(300);")
            for eid, ch in (('EV_coin_well', 2), ('EV_coin_well', 1), ('EV_lost_tourist', 0), ('EV_vending_alien', 0)):
                s.js(f"await __ua.event('{eid}', {ch}, {{}}); await __ua.sleep(1500);")
                shot(f'evres_{eid}_{ch}', 0.5)
                s.js("__ua.tf().scenes.go('hub'); await __ua.sleep(300);")

        def result():
            data = json.load(open(f'{ROOT}/out/rs1/summaries.json'))
            goto = '([sm, dl]) => { window.__tf.state.defeatLog = dl; window.__tf.scenes.go("result", { summary: sm }); }'
            for tag, key, win in (('victory', 'deep', True), ('bust', 'bust', False)):
                d = data[key]
                sm = d['summary']
                if win:
                    sm = dict(sm, victory=True, outcome='victory')
                page.evaluate(goto, [sm, None if win else d['defeatLog']])
                time.sleep(1.0)
                shot(f'result_{tag}_anim', 0.2)
                for _ in range(3):
                    s.click(320, 200, 0.5)
                time.sleep(1.0)
                shot(f'result_{tag}_main', 0.3)
                if s.wclick('자세히', 0.6):
                    shot(f'result_{tag}_detail', 0.3)

        def codex():
            page.evaluate("""() => { const t = window.__tf; const c = t.ctx.viewContent || t.ctx.content; const ids = c.listCoins().map(x => x.id); t.ctx.state.codex({ coins: ids, enemies: ['BOSS_slime_croupier', 'EN_gloop_twins'] }); }""")
            js("() => window.__tf.scenes.go('codex')")
            shot('codex_coins', 1.0)
            if not touch:
                s.move(120, 120, 0.7)
                shot('codex_coins_hover')
            s.js("await __ua.tab(1); await __ua.sleep(400);")
            shot('codex_tab1', 0.3)
            s.js("await __ua.tab(2); await __ua.sleep(400);")
            shot('codex_tab2', 0.3)
            s.js("await __ua.tab(3); await __ua.sleep(400);")
            shot('codex_tab3', 0.3)

        def pouch():
            start(act=1, kind='combat', row=2)
            settle()
            s.wclick('주머니', 0.8) or s.click(28, 345, 0.8)
            shot('pouch_battle', 0.5)
            js("() => window.__tf.scenes.pop && window.__tf.scenes.pop()")
            time.sleep(0.4)
            # 전투 메뉴
            js("() => { const c = window.__tf.c1; if (c) { c.thaw(); } }")
            m = c.rects()['menu']
            s.click(m['cx'], m['cy'], 0.6)
            shot('battle_menu_open', 0.3)
            s.click(320, 40, 0.4)

        def settings():
            js("() => window.__tf.scenes.go('hub')")
            time.sleep(0.5)
            js("() => window.__tf.scenes.push('settings', { returnTo: 'hub' })")
            shot('settings_idle', 0.8)
            js("() => window.__tf.scenes.push('help')")
            shot('help_idle', 0.8)
            js("() => window.__tf.scenes.go('stats')")
            shot('stats_idle', 0.8)

        def tutorial():
            page.add_init_script('window.__tfTutorial = true')
            js("() => { window.__tfTutorial = true; window.__tf.state.patchSettings({ tutorialDone: false, tutorialV2Seen: false, tutorialSeen: {} }); }")
            js("() => window.__tf.scenes.go('battle', { tutorial: true })")
            time.sleep(2.5)
            shot('tutorial_step0', 0.3)
            s.click(320, 300, 0.8)
            shot('tutorial_step1', 0.3)
            s.click(320, 300, 0.8)
            shot('tutorial_step2', 0.3)
            js("() => window.__tf.state.patchSettings({ tutorialDone: true, tutorialHints: false })")
            js("() => window.__tf.scenes.go('hub')")

        def cutscene():
            js("() => { window.__tfStory = true; window.__tf.state.patchSettings({ tutorialSeen: {} }); }")
            page.evaluate("""async () => { const tf = window.__tf; const ctx = tf.ctx; const m = await import('/src/client/scenes/runstart.js');
              const rules = await import('/src/client/rules.js'); const r0 = rules.createRun(null, { seed: 5, speciesId: 'SP_glim', dose: 0, rulesVersion: 2 }, ctx); const run = r0.run || r0; ctx.state.commitRun(run); m.goRunStart(ctx, run); }""")
            for i in range(3):
                shot(f'cutscene_intro_{i}', 2.0)
                s.click(320, 180, 0.3)
            # 막 전환 쪽지(2막 지도 도입)
            js(MAP_JS, {'act': 2, 'steps': 0})
            shot('cutscene_act2_note', 1.2)
            # 엔딩
            page.evaluate("""async () => { const tf = window.__tf; const ctx = tf.ctx; const rules = await import('/src/client/rules.js');
              const r0 = rules.createRun(null, { seed: 11, speciesId: 'SP_glim', dose: 0, rulesVersion: 2 }, ctx); let run = r0.run || r0;
              run = { ...run, act: 4, outcome: 'victory', screen: 'over', battle: null }; run.stats = { ...run.stats, floors: 7, kills: 9, bosses: 4 };
              ctx.state.commitRun(run); ctx.storyMemo = null; tf.scenes.go('result'); }""")
            for i in range(3):
                shot(f'cutscene_ending_{i}', 1.8)
                s.click(320, 180, 0.3)

        section('hub', hub)
        section('species', species)
        section('maps', maps)
        section('battles', battles)
        section('acts', battles_acts)
        section('bosses', bosses)
        section('rcoin', reward_coin)
        section('relic', reward_relic)
        section('shop', shop)
        section('rest', rest)
        section('event', event)
        section('evpick', evpick)
        section('evbig', evbig)
        section('evres', evres)
        section('result', result)
        section('codex', codex)
        section('pouch', pouch)
        section('settings', settings)
        section('tutorial', tutorial)
        section('cutscene', cutscene)
        print('errors', s.errs[:8], flush=True)
        br.close()


main()
