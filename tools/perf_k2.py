"""K2 성능: 전투 중 프레임 간격(requestAnimationFrame)과 씬 update/render CPU 시간을 잰다.
사용: python3 tools/perf_k2.py [act] [kind]"""
import os
import random
import sys
import time
from playwright.sync_api import sync_playwright
sys.path.insert(0, '/w/tools') if os.path.isdir('/w') else sys.path.insert(0, 'tools')
from k2_lib import K2  # noqa: E402
import k2_bot as bot  # noqa: E402

act = int(sys.argv[1]) if len(sys.argv) > 1 else 1
kind = sys.argv[2] if len(sys.argv) > 2 else 'combat'

HOOK = """
() => {
  const tf = window.__tf; const sc = tf.scenes;
  window.__perf = { raf: [], upd: [], rnd: [], last: 0 };
  const P = window.__perf;
  const f = (t) => { if (P.last) P.raf.push(t - P.last); P.last = t; requestAnimationFrame(f); };
  requestAnimationFrame(f);
  const ou = sc.update; sc.update = function (dt) { const t0 = performance.now(); const r = ou.call(this, dt); P.upd.push(performance.now() - t0); return r; };
  const or = sc.render; sc.render = function (g) { const t0 = performance.now(); const r = or.call(this, g); P.rnd.push(performance.now() - t0); return r; };
}
"""
STATS = """
() => {
  const P = window.__perf;
  const st = (a) => { const s = [...a].sort((x, y) => x - y); const n = s.length; return { n, avg: a.reduce((x, y) => x + y, 0) / Math.max(1, n), p95: s[Math.floor(n * 0.95)] || 0, max: s[n - 1] || 0 }; };
  return { raf: st(P.raf), upd: st(P.upd), rnd: st(P.rnd) };
}
"""

with sync_playwright() as p:
    b = p.chromium.launch()
    cx = b.new_context(viewport={'width': 1280, 'height': 720}, bypass_csp=True)
    page = cx.new_page()
    k = K2(page)
    k.boot()
    k.start_battle('SP_glim', 11 + act, act, kind)
    page.evaluate(HOOK)
    rnd = random.Random(3)
    t0 = time.time()
    turns = 0
    while time.time() - t0 < 40:
        s = k.state()
        if s['screen'] != 'battle':
            break
        bot.play_turn(k, rnd, max_tosses=4)
        bot.do_cashout(k)
        bot.wait_resolved(k, skip_after=None, timeout=20)
        turns += 1
    r = page.evaluate(STATS)
    print('turns', turns, 'screen', k.state() and k.state()['screen'])
    for key, label in (('raf', 'rAF 간격(ms)'), ('upd', 'scenes.update(ms)'), ('rnd', 'scenes.render(ms)')):
        v = r[key]
        print(f"{label}: 평균 {v['avg']:.2f}  p95 {v['p95']:.2f}  최대 {v['max']:.2f}  (n={v['n']})")
    print('errors', k.errors[:3])
    b.close()
