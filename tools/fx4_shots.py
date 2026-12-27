"""FX4 캡처: 보스 컷인·페이즈 대사·사망 카드·엔딩·인트로·막 쪽지.
사용: docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/fx4_shots.py http://127.0.0.1:8254 pc|mobile [boss|intro|death|ending|act|all]
캡처: out/fx4/<pc|mobile>_*.png"""
import os
import sys
import time
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8254'
WHICH = sys.argv[2] if len(sys.argv) > 2 else 'pc'
WHAT = sys.argv[3] if len(sys.argv) > 3 else 'all'
os.environ['BASE'] = BASE
sys.path.insert(0, '/w/tools') if os.path.isdir('/w') else sys.path.insert(0, 'tools')
from k2_lib import K2  # noqa: E402
import k2_lib  # noqa: E402

OUT = '/w/out/fx4' if os.path.isdir('/w') else os.path.abspath('out/fx4')
os.makedirs(OUT, exist_ok=True)
k2_lib.OUT = OUT
VP = {'pc': ({'width': 1280, 'height': 720}, False), 'mobile': ({'width': 844, 'height': 390}, True)}[WHICH]

CUT_JS = """
async ({kind, species, dose, outcome, act, memo}) => {
  const tf = window.__tf; const ctx = tf.ctx;
  const rr = await import('/src/shared/run.js');
  let { run } = rr.createRun(ctx.content, { seed: 11, speciesId: species, dose });
  run = { ...run, act, outcome, screen: 'over', hp: outcome === 'defeat' ? 0 : run.hp, battle: null };
  run.stats = { ...run.stats, floors: 7, kills: 9, bosses: outcome === 'victory' ? 3 : 0 };
  ctx.state.commitRun(run);
  ctx.storyMemo = memo || null;
  tf.scenes.go('result');
  return true;
}
"""


def snap(k, name, wait=0.0):
    if wait:
        time.sleep(wait)
    k.page.screenshot(path=f'{OUT}/{WHICH}{"_rf" if os.environ.get("REDUCE") else ""}_{name}.png')


def scene(k):
    return k.page.evaluate("() => window.__tf.scene()")


def tap(k, x, y):
    k.click(x, y, wait=0.2)


def main():
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required'])
        vp, touch = VP
        ctx = b.new_context(viewport=vp, bypass_csp=True, device_scale_factor=1, has_touch=touch, is_mobile=touch)
        ctx.add_init_script('window.__tfStory = true')
        page = ctx.new_page()
        k = K2(page)
        page.on('response', lambda r: print('HTTP', r.status, r.url) if r.status >= 400 else None)
        k.boot()
        if os.environ.get('REDUCE'):
            page.evaluate("() => window.__tf.state.patchSettings({ reduceFx: true })")
            time.sleep(0.3)
            WHICH_TAG = 'rf'
        if WHAT in ('boss', 'all'):
            for boss_act, kind in [(1, 'boss'), (4, 'boss')]:
                page.evaluate("() => { window.__tf.state.patchSettings({ tutorialSeen: {} }); if (window.__tf.k2) delete window.__tf.k2; }")
                r = page.evaluate(k2_lib.START_JS, {'species': 'SP_glim', 'seed': 7, 'act': boss_act, 'kind': kind, 'pouch': None, 'items': None, 'hp': None, 'relics': None})
                print('boss start', boss_act, r)
                for i, w in enumerate([0.35, 0.5, 0.7, 0.9, 1.2, 1.5]):
                    snap(k, f'boss_a{boss_act}_{i}', w)
                tap(k, 320, 120)
                snap(k, f'boss_a{boss_act}_tap', 0.4)
                k.page.evaluate("() => window.__tf.scenes.go('hub')")
                time.sleep(0.3)
        if WHAT in ('death', 'all'):
            page.evaluate(CUT_JS, {'kind': 'death', 'species': 'SP_echo', 'dose': 0, 'outcome': 'defeat', 'act': 1, 'memo': {'bossId': 'BOSS_slime_croupier', 'kind': 'boss', 'act': 1}})
            for i, w in enumerate([0.4, 1.2, 2.0]):
                snap(k, f'death_boss_{i}', w)
            tap(k, 320, 200)
            snap(k, 'death_after', 1.0)
            page.evaluate(CUT_JS, {'kind': 'death', 'species': 'SP_moog', 'dose': 0, 'outcome': 'defeat', 'act': 3, 'memo': None})
            snap(k, 'death_act3', 1.4)
        if WHAT in ('ending', 'all'):
            page.evaluate(CUT_JS, {'kind': 'end', 'species': 'SP_null', 'dose': 1, 'outcome': 'victory', 'act': 4, 'memo': None})
            for i in range(8):
                snap(k, f'end_{i}', 1.6)
                print('end scene', scene(k), page.evaluate("() => { const c = window.__tf.scenes.current(); return c && c.scene.debug }"))
                tap(k, 320, 180)
            snap(k, 'end_result', 1.5)
        if WHAT in ('intro', 'all'):
            page.evaluate("() => { const s = window.__tf.state; s.patchSettings({ tutorialSeen: {} }); }")
            page.evaluate("""async () => { const tf = window.__tf; const ctx = tf.ctx; const m = await import('/src/client/scenes/runstart.js');
              const rr = await import('/src/shared/run.js'); const { run } = rr.createRun(ctx.content, { seed: 5, speciesId: 'SP_glim', dose: 0 }); ctx.state.commitRun(run); m.goRunStart(ctx, run); }""")
            for i in range(5):
                snap(k, f'intro_{i}', 2.2)
                tap(k, 320, 180)
            snap(k, 'intro_after', 1.0)
            print('seen', page.evaluate("() => window.__tf.state.save.settings.tutorialSeen"))
        if WHAT in ('act', 'all'):
            page.evaluate("""async () => { const tf = window.__tf; const ctx = tf.ctx; const rm = await import('/src/shared/runmap.js'); const rr = await import('/src/shared/run.js');
              let { run } = rr.createRun(ctx.content, { seed: 5, speciesId: 'SP_glim', dose: 0 });
              const gm = rm.generateMap(ctx.content, { act: 2, rngState: run.rng.map }); run = { ...run, act: 2, map: gm.map, rng: { ...run.rng, map: gm.rngState } };
              ctx.state.commitRun(run); tf.scenes.go('runMap'); }""")
            snap(k, 'act2', 0.9)
        if WHAT in ('misc', 'all'):
            page.evaluate("() => window.__tf.scenes.go('speciesSelect')")
            snap(k, 'species', 1.0)
            page.evaluate("""() => { const tf = window.__tf; tf.state.codex({ enemies: ['BOSS_slime_croupier', 'EN_gloop_twins'] }); tf.scenes.go('codex'); }""")
            snap(k, 'codex', 0.8)
            page.evaluate("() => window.__tf.scenes.go('hub')")
            snap(k, 'hub', 0.8)
            page.evaluate("""async () => { const tf = window.__tf; const ctx = tf.ctx; const rr = await import('/src/shared/run.js');
              const { run } = rr.createRun(ctx.content, { seed: 5, speciesId: 'SP_glim', dose: 0 }); tf.state.patchSettings({ tutorialSeen: { cutIntro: true } }); ctx.state.commitRun(run); tf.scenes.go('runMap'); }""")
            snap(k, 'map_a1', 0.9)
        print('errors', k.errors[:6])
        b.close()


main()
