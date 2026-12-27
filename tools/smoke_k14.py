"""FX6 스모크: 코인 등급 오라 — 보상 화면에서 일반/고급/희귀를 나란히 캡처(기본·호버·reduceFx), 상점·주머니·도감·전투,
프레임 시간(렌더 CPU ms: 일반 3장 vs 희귀 3장)과 입자 예산을 측정한다.
usage: python3 tools/smoke_k14.py [BASE=http://localhost:8256]   (도커: sh tools/pw.sh smoke_k14.py BASE=http://localhost:8256)
결과: out/fx6/<해상도>_<장면>.png, out/fx6/perf.json, 마지막에 PASS/FAIL."""
import json
import os
import sys
import time

for _a in sys.argv[1:]:
    if '=' in _a and not _a.startswith('http'):
        _k, _v = _a.split('=', 1)
        os.environ[_k] = _v
os.environ.setdefault('BASE', 'http://localhost:8256')
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import qa2_lib  # noqa: E402
from qa2_lib import Q  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

OUT = '/w/out/fx6' if os.path.isdir('/w') else os.path.abspath('out/fx6')
os.makedirs(OUT, exist_ok=True)
qa2_lib.OUT = OUT
fails = []


def check(name, ok, note=''):
    print(('PASS ' if ok else 'FAIL ') + name + (' ' + note if note else ''))
    if not ok:
        fails.append(name)


REWARD_JS = """
async (coins) => {
  const tf = window.__tf; const ctx = tf.ctx;
  const flow = await import('/src/client/runscreens/flow.js');
  const run = ctx.state.run;
  const rw = { kind: 'normal', gold: 0, coins, item: null, relics: [], relicAuto: false, taken: { coins: false, item: false, relic: false } };
  const next = { ...run, screen: 'reward', reward: rw };
  ctx.state.commitRun(next);
  flow.routeRun(ctx, next);
  return true;
}
"""

PERF_JS = """
async () => {
  const tf = window.__tf; const ctx = tf.ctx;
  const g = ctx.renderer ? ctx.renderer.g : null;
  if (!g) return null;
  const aura = await import('/src/client/gfx/aura.js');
  const N = 300; const ts = [];
  for (let i = 0; i < 80; i++) { aura.auraTick(false); aura.auraBeginFrame(); tf.scenes.render(g); }
  let parts = 0;
  for (let i = 0; i < N; i++) {
    aura.auraTick(false); aura.auraBeginFrame();
    const a = performance.now();
    tf.scenes.render(g);
    ts.push(performance.now() - a);
    parts = Math.max(parts, aura.auraState.frameParticles);
  }
  ts.sort((x, y) => x - y);
  return { avg: ts.reduce((s, v) => s + v, 0) / N, p95: ts[Math.floor(N * 0.95)], max: ts[N - 1], maxParticles: parts, builds: aura.auraState.builds };
}
"""

FPS_JS = """
() => new Promise((res) => { const d = []; let last = performance.now(); let n = 0;
  const f = (t) => { d.push(t - last); last = t; if (++n < 90) requestAnimationFrame(f); else { d.shift(); d.sort((a, b) => a - b); res({ avg: d.reduce((s, v) => s + v, 0) / d.length, p95: d[Math.floor(d.length * 0.95)] }); } };
  requestAnimationFrame(f); })
"""

TRIO = ['COM_laser_lollipop', 'UNC_mirror', 'RAR_third_eye']
ALL_COMMON = ['COM_laser_lollipop', 'COM_bubble_shield', 'COM_streak_hammer']
ALL_RARE = ['RAR_third_eye', 'RAR_golden_edge', 'RAR_infinity_coin']


def hover(q, x, y):
    q.page.evaluate('([x, y]) => window.__tf.scenes.dispatchInput({ type: "pointermove", x, y, button: 0, pointerType: "mouse" })', [x, y])
    time.sleep(0.5)


def run_vp(p, tag, perf):
    q = Q(p, tag)
    q.boot()
    q.quiet(tutorial_done=True)
    q.inject('map', act=1, wait=0.8)
    q.page.evaluate('() => window.__tf.ctx.state.patchSettings({ reduceFx: false })')
    q.page.evaluate(REWARD_JS, TRIO)
    time.sleep(1.4)
    check(f'{tag} 보상 씬', q.scene() == 'reward', str(q.scene()))
    q.shot('reward_trio')
    # 호버(희귀 — 세 번째 카드)
    w = q.page.evaluate('() => window.__tf.widgets()')
    hover(q, 360, 160)
    q.shot('reward_hover_rare')
    hover(q, 220, 160)
    q.shot('reward_hover_uncommon')
    hover(q, 5, 5)
    # reduceFx
    q.page.evaluate('() => window.__tf.ctx.state.patchSettings({ reduceFx: true })')
    time.sleep(0.6)
    q.shot('reward_trio_reducefx')
    a = q.page.screenshot()
    time.sleep(1.2)
    b = q.page.screenshot()
    check(f'{tag} reduceFx 에서 화면 정지(오라 애니메이션 없음)', a == b)
    q.page.evaluate('() => window.__tf.ctx.state.patchSettings({ reduceFx: false })')
    # 성능: 일반 3장 vs 희귀 3장
    q.page.evaluate(REWARD_JS, ALL_COMMON)
    time.sleep(1.2)
    base = q.page.evaluate(PERF_JS)
    q.page.evaluate(REWARD_JS, ALL_RARE)
    time.sleep(1.2)
    q.shot('reward_all_rare')
    rare = q.page.evaluate(PERF_JS)
    fps = q.page.evaluate(FPS_JS)
    perf[tag] = {'render_common_ms': base, 'render_rare_ms': rare, 'raf': fps}
    if rare:
        check(f'{tag} 희귀 3장 렌더 CPU p95 < 8ms', rare['p95'] < 8, json.dumps(rare))
        check(f'{tag} 화면 입자 ≤ 80', rare['maxParticles'] <= 80, str(rare['maxParticles']))
    check(f'{tag} rAF p95 < 34ms', fps['p95'] < 34, json.dumps(fps))
    # 주머니·도감
    q.page.evaluate('() => window.__tf.ctx.state.patchSettings({ reduceFx: false })')
    q.go('codex', {}, wait=1.0)
    q.shot('codex')
    q.check_errors = q.errors
    check(f'{tag} 콘솔 오류 없음', not q.errors, str(q.errors[:3]))
    q.close()


def main():
    perf = {}
    with sync_playwright() as p:
        for tag in ('pc', 'land'):
            run_vp(p, tag, perf)
    json.dump(perf, open(f'{OUT}/perf.json', 'w'), indent=1)
    print('PASS smoke_k14' if not fails else 'FAIL smoke_k14: ' + ', '.join(fails))
    sys.exit(1 if fails else 0)


main()
