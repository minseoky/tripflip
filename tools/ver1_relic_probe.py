"""VER1: resume_audit reward_relic_taken_{elite,boss} 불일치 원인 규명 프로브.
단계마다 런 상태(화면·결과·보상 유물)를 찍고, 유물 수령 → 새로고침 → 이어하기 결과를 본다.
usage: docker run --rm --network host -v /home/agent/work/tripflip:/w -w /w lunch-pw:1 python3 tools/ver1_relic_probe.py [BASE] [seed...]"""
import sys
import time
sys.path.insert(0, '/w/tools')
from playwright.sync_api import sync_playwright
from fx41_lib import S

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://localhost:8366')
SEEDS = [int(a) for a in sys.argv[1:] if a.isdigit()] or [7]
SNAP = """() => { const t = window.__tf; const r = t.ctx.state.run; const c = t.scenes.current();
  return { scene: c && c.id, run: !!r, screen: r && r.screen, outcome: r && r.outcome, hp: r && r.hp,
    rewardRelics: r && r.reward && r.reward.relics, relics: r && r.relics, saved: null }; }"""


def one(p, kind, seed):
    br = p.chromium.launch()
    ctx = br.new_context(viewport={'width': 1280, 'height': 720}, bypass_csp=True)
    page = ctx.new_page()
    s = S(page, False, BASE, '/w/out/ver1', f'probe_{kind}')
    s.boot()
    page.evaluate(f"async () => {{ await __ua.node('{kind}', {{ seed: {seed} }}); await __ua.sleep(600); }}")
    print(kind, seed, 'battle', page.evaluate(SNAP))
    win = page.evaluate("async () => { const d = await import('/src/client/runscreens/debug.js'); const fl = await import('/src/client/runscreens/flow.js'); const c = __ua.tf().ctx; const res = d.winBattle(c.content, c.state.run); if (!res || !res.run) return 'winBattle 실패'; c.state.commitRun(res.run); fl.routeRun(c, res.run); await __ua.sleep(2400); return res.run.screen; }")
    after = page.evaluate(SNAP)
    print(kind, seed, 'k3AutoWin →', win, after)
    if not after['run'] or after['screen'] != 'reward':
        print('  → 보상 화면이 아님: 감사 하네스 문제(정책 봇이 졌거나 런 종료)')
        br.close()
        return
    page.evaluate("async () => { const fl = await import('/src/client/runscreens/flow.js'); fl.runAct(__ua.tf().ctx, {type: 'takeRelic', index: 0}); await __ua.sleep(120); }")
    print(kind, seed, 'takeRelic →', page.evaluate(SNAP))
    time.sleep(2.5)
    page.reload()
    page.wait_for_function('() => window.__tfReady === true', timeout=30000)
    time.sleep(3)
    ok = page.evaluate("async () => { const m = await import('/src/client/resume.js'); const t = window.__tf; return m.hasSavedRun(t.ctx) ? m.resumeRun(t.ctx) : 'nosave'; }")
    time.sleep(1.5)
    print(kind, seed, 'resume', ok, page.evaluate(SNAP))
    br.close()


with sync_playwright() as p:
    for kind in ('elite', 'boss'):
        for seed in SEEDS:
            one(p, kind, seed)
