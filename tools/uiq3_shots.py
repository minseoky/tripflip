"""UIQ3 연출 강도 티어 전/후 캡처. out/uiq3/<prefix>_<화면>_<WxH>.png (+ 틱마다 overlay.stats·fx.state 한 줄 로그)
usage: docker run --rm --network host -v /home/agent/work/tripflip:/w -w /w lunch-pw:1 python3 tools/uiq3_shots.py http://127.0.0.1:8342 pc after [entry,kill,attack,toss,defeat]
START 와 장면 순서는 uiq0_shots.py(전 상태 캡처)와 같아 before(out/uiq0 사본)와 같은 틱으로 비교된다.
"""
import os
import sys
import time
import traceback

sys.path.insert(0, '/w/tools' if os.path.isdir('/w') else 'tools')
from playwright.sync_api import sync_playwright  # noqa: E402
from fx41_lib import S, ROOT  # noqa: E402
import c1_lib as L  # noqa: E402

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://127.0.0.1:8342')
MODE = next((a for a in sys.argv[1:] if a in ('pc', 'touch')), 'pc')
PREFIX = next((a for a in sys.argv[1:] if a in ('before', 'after')), 'after')
ONLY = set((next((a for a in sys.argv[1:] if not a.startswith('http') and a not in ('pc', 'touch', 'before', 'after')), '')).split(',')) - {''}
OUT = f'{ROOT}/out/uiq3'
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
STATS = "() => { const tf = window.__tf; const c = tf.c1; const o = c && c.S && c.S.overlay ? c.S.overlay.stats() : null; return { o, fx: tf.ctx.fx.state ? tf.ctx.fx.state() : null }; }"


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
            path = f'{OUT}/{PREFIX}_{name}_{RES}.png'
            page.screenshot(path=path)
            try:
                print('shot', path, js(STATS), flush=True)
            except Exception:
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

        def start(act=1, kind='combat', row=2, seed=7, hp=None, first=False):
            js("() => { if (window.__tf.c1) { try { window.__tf.c1.thaw(); } catch (e) {} delete window.__tf.c1; } }")
            r = js(START, {'act': act, 'kind': kind, 'row': row, 'seed': seed, 'hp': hp, 'pouch': None, 'species': None})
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
            for i in range(n):
                hand = c.rects()['hand']
                if not hand:
                    break
                h = hand[0]
                js("(o) => window.__tf.c1.force(o)", {'face': faces[i % len(faces)], 'bust': False, 'inst': h['inst']})
                js("(inst) => window.__tf.c1.throwCoin(inst, {})", h['inst'])
                c.wait_idle(30)
                time.sleep(0.2)

        def entry():
            # 보스 입장: 같은 t20/t60(전 캡처와 동일) + 직렬화 순서 확인용 t8·t40·t90·t140·t200
            r = start(act=1, kind='boss', row=8, first=True)
            print('boss', r, flush=True)
            last = 0
            for t in (8, 20, 40, 60, 90, 140, 200):
                step(t - last)
                last = t
                shot(f'boss_entry_t{t}')
            thaw()

        def attack():
            start(act=2, kind='boss', row=8)
            settle()
            place(2)
            js("() => window.__tf.c1.setHeat(7)")
            js("() => window.__tf.c1.S.refreshPreview()")
            time.sleep(0.3)
            js("() => window.__tf.c1.S.cashout()")
            last = 0
            for t in (40, 90, 140):
                step(t - last)
                last = t
                shot(f'boss_attack_t{t}')
            thaw()
            c.wait_idle(40)

        def kill():
            start(act=1, kind='boss', row=8)
            settle()
            place(1)
            js("() => { const c = window.__tf.c1; const S = c.S; S.run.battle.enemies.forEach((e) => { e.hp = 1; }); S.disp.enemies.forEach((e) => { e.hp = 1; }); S.cashout(); }")
            last = 0
            for t in (20, 50, 90, 130, 170):
                step(t - last)
                last = t
                shot(f'boss_kill_t{t}')
            thaw()

        def toss():
            for label, heat in (('t2_35pct', 6), ('t2_26pct', 5), ('t3_82pct', 9)):
                start(act=1, kind='combat', row=2)
                settle()
                place(2)
                js("(h) => window.__tf.c1.setHeat(h)", heat)
                js("() => window.__tf.c1.S.refreshPreview()")
                hand = c.rects()['hand']
                if not hand:
                    continue
                js("(o) => window.__tf.c1.force(o)", {'face': 'H', 'bust': False, 'inst': hand[0]['inst']})
                js("(inst) => window.__tf.c1.throwCoin(inst, {})", hand[0]['inst'])
                land = js("() => { const f = [...window.__tf.c1.S.flights.values()][0]; return f ? f.land : 30; }")
                step(land + 18)
                shot(f'toss_{label}_t18')
                step(24)
                shot(f'toss_{label}_t42')
                thaw()
                c.wait_idle(40)

        def elite():
            r = start(act=3, kind='elite', row=4)
            print('elite', r, flush=True)
            if not r.get('ok'):
                return
            step(30)
            shot('elite_entry_t30')
            thaw()

        def phase():
            # 보스 단계 전환: 체력을 낮춰 정산 → 단계 이벤트(스모크 용; 없으면 건너뜀)
            r = start(act=2, kind='boss', row=8)
            settle()
            place(1)
            js("() => { const c = window.__tf.c1; const S = c.S; S.run.battle.enemies.forEach((e) => { e.hp = Math.max(2, Math.floor(e.hp * 0.45)); }); S.disp.enemies.forEach((e) => { e.hp = Math.max(2, Math.floor(e.hp * 0.45)); }); S.cashout(); }")
            last = 0
            for t in (30, 70, 110):
                step(t - last)
                last = t
                shot(f'boss_phase_t{t}')
            thaw()

        def defeat():
            start(act=1, kind='combat', row=2, hp=1)
            settle()
            js("() => window.__tf.c1.S.cashout()")
            thaw()
            time.sleep(7.0)
            shot('result_defeat_main', 0.5)

        section('entry', entry)
        section('attack', attack)
        section('kill', kill)
        section('toss', toss)
        section('elite', elite)
        section('phase', phase)
        section('defeat', defeat)
        print('errors', s.errs[:8], flush=True)
        br.close()


main()
