"""SLOP4 캡처(v2): 종족 선택(부제) · 도감 종족 탭 · 인트로 컷 → 1막 소개 · 엔딩 컷 → out/slop4/*.png.
사용: docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/smoke_slop4.py BASE=http://127.0.0.1:8372 [VP=pc|land]"""
import os
import sys
import time

sys.path.insert(0, '/w/tools' if os.path.isdir('/w') else 'tools')
for a in sys.argv[1:]:
    if a.startswith('BASE='):
        os.environ['BASE'] = a[5:]
    if a.startswith('VP='):
        os.environ['VP'] = a[3:]
import qa2_lib  # noqa: E402
from qa2_lib import Q  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

OUT = '/w/out/slop4' if os.path.isdir('/w') else os.path.abspath('out/slop4')
os.makedirs(OUT, exist_ok=True)
qa2_lib.OUT = OUT
VP = os.environ.get('VP', 'pc')
checks = []


def check(name, ok, extra=''):
    checks.append((name, bool(ok)))
    print(('PASS ' if ok else 'FAIL ') + name + (f'  {extra}' if extra else ''), flush=True)


MAKE_RUN = """async ({ species, act, outcome }) => {
  const tf = window.__tf; const ctx = tf.ctx;
  const rr = await import('/src/shared/run.js');
  let { run } = rr.createRun(ctx.content, { seed: 5, speciesId: species, dose: 0 });
  if (act > 1 || outcome) {
    const rm = await import('/src/shared/runmap.js');
    const gm = rm.generateMap(ctx.content, { act, rngState: run.rng.map });
    run = { ...run, act, map: gm.map, rng: { ...run.rng, map: gm.rngState } };
  }
  if (outcome) { run = { ...run, outcome, screen: 'over', hp: run.hp, battle: null }; run.stats = { ...run.stats, floors: 7, kills: 9, bosses: 3 }; }
  ctx.state.commitRun(run);
  return true;
}"""

def tap(lx=320, ly=180):
    """논리 좌표(640×360) 기준 탭 — 캔버스 실제 크기에 맞춰 환산."""
    r = q.page.evaluate("() => { const b = document.getElementById('game').getBoundingClientRect(); return [b.left, b.top, b.width, b.height]; }")
    q.page.mouse.click(r[0] + r[2] * lx / 640, r[1] + r[3] * ly / 360)


with sync_playwright() as p:
    q = Q(p, VP)
    q.page.add_init_script('window.__tfStory = true')
    q.boot(rules='2')
    q.quiet()
    # 1) 종족 선택·도감 종족 탭: 새 부제
    q.page.evaluate("() => { const sv = window.__tf.state.save; sv.unlocks.species = ['SP_glim', 'SP_moog', 'SP_carapace', 'SP_zizi', 'SP_null', 'SP_echo']; }")
    q.go('speciesSelect')
    subs = q.page.evaluate("() => { const c = window.__tf.ctx; const sp = (c.raw2 && c.raw2.species) || c.raw.species; return sp.species.map(s => s.subtitle); }")
    check('종족 부제 새 문구', '버섯 모자 · 안전형' in subs and '갑각 · 반격형' in subs and '그림자 · 뒷면형' in subs and not any('탐욕형' in s or '특화' in s for s in subs), str(subs))
    for i, name in [(1, 'moog'), (2, 'carapace'), (4, 'null')]:
        tap(60 + 104 * i, 75)
        time.sleep(0.7)
        q.shot(f'species_{name}')
    q.page.evaluate("() => { const tf = window.__tf; tf.state.codex({ species: ['SP_glim', 'SP_moog', 'SP_carapace', 'SP_zizi', 'SP_null', 'SP_echo'] }); }")
    q.go('codex')
    tap(243, 48)
    time.sleep(0.6)
    q.shot('codex_species')
    for i, name in [(1, 'moog'), (2, 'carapace'), (4, 'null')]:
        tap(46 + 70 * i, 125)
        time.sleep(0.5)
        q.shot(f'codex_{name}')
    q.go('hub')
    # 2) 인트로 컷 → 1막 소개
    q.page.evaluate("() => window.__tf.state.patchSettings({ tutorialSeen: {} })")
    q.page.evaluate(MAKE_RUN, {'species': 'SP_glim', 'act': 1, 'outcome': None})
    q.page.evaluate("""async () => { const tf = window.__tf; const m = await import('/src/client/scenes/runstart.js'); m.goRunStart(tf.ctx, tf.ctx.state.save.run); }""")
    for i in range(8):
        time.sleep(2.4)
        q.shot(f'intro_{i}')
        if q.scene() != 'cutscene':
            break
        tap()
    time.sleep(2.2)
    q.shot('act1_intro')
    check('인트로 이후 지도 장면', q.scene() == 'runMap', q.scene())
    txt = q.page.evaluate("() => { const f = window.__tf.ctx.raw.flavor; return f.actIntro.ACT_1.lines; }")
    check('1막 소개 lines 가 환각 세계 줄부터', len(txt) == 1 and txt[0].startswith('환각 세계'), str(txt))
    # 3) 엔딩 컷
    q.page.evaluate(MAKE_RUN, {'species': 'SP_null', 'act': 4, 'outcome': 'victory'})
    q.page.evaluate("() => window.__tf.scenes.go('result')")
    for i in range(8):
        time.sleep(2.4)
        q.shot(f'ending_{i}')
        tap()
    check('콘솔 오류 없음', not q.errors, str(q.errors[:3]))
    q.close()

bad = [n for n, ok in checks if not ok]
print(f'\n{len(checks) - len(bad)}/{len(checks)} 통과')
sys.exit(1 if bad else 0)
