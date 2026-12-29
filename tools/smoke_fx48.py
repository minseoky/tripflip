"""FX48 캡처: 다수 적 전투(체력을 낮춰 초과가 생기게) → 코인 두 장 던짐 → 판 아래 "초과 N" 칩·적 머리 위 "−N 처치"·적 호버 툴팁·코인 호버.
usage: docker run --rm --network host -e BASE=http://127.0.0.1:8325 -v /home/agent/work/tripflip:/w -w /w lunch-pw:1 python3 tools/smoke_fx48.py [pc|touch]
캡처: out/fx48/<mode>_*.png (Read 로 눈으로 확인)."""
import os
import sys
import time

sys.path.insert(0, '/w/tools')
from playwright.sync_api import sync_playwright
import c1_lib as L

MODE = sys.argv[1] if len(sys.argv) > 1 else 'pc'
NCOINS = int(sys.argv[2]) if len(sys.argv) > 2 else 2
OUT = '/w/out/fx48'
os.makedirs(OUT, exist_ok=True)
FAILS = []

START = """
async ({hp, nEnemies}) => {
  const tf = window.__tf; const ctx = tf.ctx;
  const rules = await import('/src/client/rules.js');
  const c2 = ctx.contentV2; const v2 = await import('/src/shared/v2/index.js');
  for (let seed = 1; seed < 80; seed++) {
    let { run } = v2.createRun(c2, { seed, speciesId: 'SP_glim', dose: 0 });
    run.hp = run.maxHp = 80;
    run.pouch = { ...run.pouch, cards: Array.from({ length: 10 }, (_, i) => ({ inst: 'k' + (i + 1), id: 'BAS_jab', up: { H: 0, T: 0 }, merged: false })), nextInst: 11 };
    const n = run.map.nodes.find((x) => x.type === 'combat');
    run.map.start.push(n.id);
    const r = rules.dispatchRun(c2, run, { type: 'selectNode', node: n.id });
    if (r.run.screen !== 'battle') continue;
    const b = r.run.battle;
    if (b.enemies.length < nEnemies) continue;
    for (const e of b.enemies) { e.hp = hp; }
    ctx.state.commitRun(r.run);
    tf.scenes.go('battle', { events: r.battleEvents });
    return { ok: true, seed, enemies: b.enemies.map((e) => e.id + ':' + e.hp + '/' + e.maxHp) };
  }
  return { ok: false, why: 'no multi-enemy combat node' };
}
"""


def check(cond, msg):
    print(('  ok  ' if cond else '  FAIL ') + msg, flush=True)
    if not cond:
        FAILS.append(msg)


with sync_playwright() as pw:
    b = pw.chromium.launch()
    vp = {'width': 1280, 'height': 720} if MODE == 'pc' else {'width': 844, 'height': 390}
    kw = {'viewport': vp, 'bypass_csp': True}
    if MODE == 'touch':
        kw.update({'has_touch': True, 'is_mobile': True, 'device_scale_factor': 2})
    ctx = b.new_context(**kw)
    page = ctx.new_page()
    c = L.C1(page)
    c.boot()
    page.evaluate("() => window.__tf.state.patchSettings({ tutorialHints: false, tutorialDone: true, reduceFx: false })")

    def shot(name):
        time.sleep(0.3)
        page.screenshot(path=f'{OUT}/{MODE}_{name}.png')

    r = page.evaluate(START, {'hp': 4, 'nEnemies': 2})
    print(r, flush=True)
    check(r.get('ok'), '다수 적 전투 시작')
    c.wait_ready()
    page.evaluate("() => { const c = window.__tf.c1; c.skip(); }")
    c.wait_idle()
    time.sleep(0.5)
    shot('0_start')
    for _ in range(NCOINS):
        rc = c.rects()
        hand = rc['hand'][0]
        c.drag_up(hand['cx'], hand['cy'])
        c.wait_idle()
        time.sleep(0.5)
    st = c.state()
    print({k: st[k] for k in ('table', 'turn', 'heat')}, flush=True)
    shot(f'1_coins{NCOINS}')
    pv = page.evaluate("() => { const S = window.__tf.c1; return JSON.stringify(S.state().enemies.map(e => e.pv || null)); }")
    print('enemy pv', pv, flush=True)
    rc = c.rects()
    for h in rc.get('hot', []):
        if h.get('kind') == 'enemy':
            c.move(h['x'] + h['w'] // 2, h['y'] + h['h'] // 2)
            shot(f'2_enemy_tip{NCOINS}')
            break
    print('errors', c.errors[:5], flush=True)
    b.close()
print('FAILS', FAILS)
