"""FX63 캡처: 전체 피해 묶음 비트 연속 프레임. usage: bash tools/fx63_srv.sh start; docker run --rm --network host -v /home/agent/work/tripflip:/w -w /w lunch-pw:1 python3 tools/fx63_shots.py [BASE] --prefix=before|after
합성 damage 잡(모든 적 -N)을 연출 감독에 넣고 freeze/step 으로 틱 단위로 찍는다. 결과: out/fx63/<prefix>_<모드>_<n>_t<틱>.png + 틱 로그."""
import sys
import time
sys.path.insert(0, '/w/tools')
from playwright.sync_api import sync_playwright
from fx41_lib import S

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://localhost:8359')
PREFIX = next((a.split('=', 1)[1] for a in sys.argv if a.startswith('--prefix=')), 'after')
FRAMES = [3, 9, 20, 40]  # 시작 · 중간 · 사망 시작 근처 · 끝
JOB = """
const tf = window.__tf; const S = tf.c1.S;
const mk = (e, amt, blocked) => ({ t: 'damage', source: 'player', target: e.instId, amount: amt, blocked, hpLoss: amt - blocked, hp: Math.max(0, e.hp - (amt - blocked)), kind: 'nonAttack', hits: 1, inst: 'fx63' });
const evs = [];
S.disp.enemies.filter((e) => e.alive).forEach((e, i) => { const d = mk(e, Math.min(e.hp, 6 + i * 4), i === 1 ? 3 : 0); evs.push(d); if (d.hp <= 0) evs.push({ t: 'death', target: e.instId, id: e.id }); });
const job = { events: evs, coinIdx: new Map(), final: S.run.battle, causes: new Map() };
LEGACY
S.dir.enqueue(job);
"""
LEGACY = "S.dir.doEvent = Object.getPrototypeOf(Object.getPrototypeOf(S.dir)).doEvent.bind(S.dir);"

with sync_playwright() as pw:
    br = pw.chromium.launch()
    for touch in (False, True):
        w, h = (844, 390) if touch else (1280, 720)
        ctx = br.new_context(viewport={'width': w, 'height': h}, has_touch=touch, is_mobile=touch, bypass_csp=True)
        s = S(ctx.new_page(), touch, BASE, '/w/out/fx63', 'x')
        s.boot()
        mode = 'touch' if touch else 'pc'
        s.js("const m = await import('/src/client/explain/schedule.js'); const tf = __ua.tf();"
             " for (const id of ['firstBattle', 'secondBattle']) { tf.ctx.state.patchSettings(m.hintSeenPatch(tf.ctx.state.settings, id)); }")
        ENC = [['EN_slime_slot', 'EN_spore_puff', 'EN_drip_bat'], ['EN_moon_snail', 'EN_cap_dancer', 'EN_neon_tadpole'], ['EN_mush_knight', 'EN_lantern_jelly']]
        for n, enc in enumerate(ENC):
            kind, act = 'combat', 2
            s.js(f"await __ua.newRun({{act: {act}}}); __ua.tf().ctx.state.run.map.nodes.find((x) => x.type === 'combat').encounter = {enc!r}; await __ua.node('{kind}', {{keep: true}}); await __ua.sleep(2500);")
            for _ in range(20):
                if s.page.evaluate("() => window.__tf.c1 ? window.__tf.c1.rects().hand.length : 0"):
                    break
                time.sleep(0.5)
            s.page.evaluate("() => window.__tf.c1.skip()")
            time.sleep(0.8)
            cnt = s.page.evaluate("() => window.__tf.c1.S.disp.enemies.filter(e => e.alive).length")
            if cnt < 2:
                print(mode, n, 'enemies', cnt, 'skip')
                continue
            legacy = LEGACY if PREFIX == 'before' else ''
            s.page.evaluate("() => { window.__tf.c1.freeze(); }")
            s.page.evaluate("() => {" + JOB.replace('LEGACY', legacy) + "}")
            done = 0
            log = []
            for f in FRAMES:
                s.page.evaluate(f"() => window.__tf.c1.step({f - done})")
                done = f
                time.sleep(0.25)
                hp = s.page.evaluate("() => [...window.__tf.c1.S.stage.units.values()].map(u => [u.instId, Math.round(u.hpShown), +u.hpGhost.toFixed(2), u.dying])")
                log.append((f, hp))
                s.shot(f'{PREFIX}_{mode}_{n}_t{f:02d}')
            for f, hp in log:
                print(mode, n, 't', f, hp)
            s.page.evaluate("() => window.__tf.c1.thaw()")
        print(mode, 'errors', s.errs[:3])
    br.close()
