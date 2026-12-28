"""FX31 캡처: 상태(축복·약화·용해·불씨·힘) 호버 툴팁, 고른 코인의 확률 변화, 손 코인 호버, 적 상태, 코인 면 상태 풀이.
usage: docker run --rm --network host -e BASE=http://127.0.0.1:8307 -v /home/agent/work/tripflip:/w -w /w lunch-pw:1 python3 tools/smoke_fx31.py [pc|touch]
캡처: out/fx31/<mode>_*.png (Read 로 눈으로 확인)."""
import os
import sys
import time

sys.path.insert(0, '/w/tools')
from playwright.sync_api import sync_playwright
import c1_lib as L

MODE = sys.argv[1] if len(sys.argv) > 1 else 'pc'
OUT = '/w/out/fx31'
os.makedirs(OUT, exist_ok=True)
FAILS = []

START = """
async () => {
  const tf = window.__tf; const ctx = tf.ctx;
  const rules = await import('/src/client/rules.js');
  const c2 = ctx.contentV2; const v2 = await import('/src/shared/v2/index.js');
  let { run } = v2.createRun(c2, { seed: 7, speciesId: 'SP_glim', dose: 0 });
  const n = run.map.nodes.filter((x) => x.type === 'combat')[0];
  run.map.start.push(n.id);
  const r = rules.dispatchRun(c2, run, { type: 'selectNode', node: n.id });
  if (r.run.screen !== 'battle') return { ok: false, why: 'screen ' + r.run.screen };
  const b = r.run.battle;
  Object.assign(b.player.statuses, { blessed: 3, weak: 2, melt: 2, ember: 2, strength: 2, spikes: 1 });
  Object.assign(b.enemies[0].statuses, { weak: 2, vulnerable: 1, melt: 3, strength: 1, spikes: 2 });
  ctx.state.commitRun(r.run);
  tf.scenes.go('battle', { events: r.battleEvents });
  return { ok: true, enemies: b.enemies.map((e) => e.id) };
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
    cdp = ctx.new_cdp_session(page)
    r = page.evaluate(START)
    print(r, flush=True)
    check(r.get('ok'), '전투 시작')
    c.wait_ready()
    page.evaluate("() => { const c = window.__tf.c1; c.skip(); }")
    c.wait_idle()
    time.sleep(0.5)

    def shot(name):
        time.sleep(0.45)
        page.screenshot(path=f'{OUT}/{MODE}_{name}.png')
        if MODE == 'touch':
            try:
                cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
            except Exception:
                pass
            time.sleep(0.2)

    def tip_text():
        return page.evaluate("() => (window.__tf.tipDrawn || []).slice(-1)[0] || null")

    def poke(h):
        x, y = h['x'] + h['w'] // 2, h['y'] + h['h'] // 2
        if MODE == 'touch':  # 길게 누르기(툴팁) — 누른 채로 캡처하고 뗀다
            px, py = c.pt(x, y)
            cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': px, 'y': py}]})
            time.sleep(0.9)
        else:
            c.move(x, y)

    shot('0_start')
    hot = c.rects().get('hot', [])
    stat = [h for h in hot if h.get('kind') == 'status']
    print([(h['status'], h.get('owner'), h['n']) for h in stat], flush=True)
    check(any(h['status'] == 'blessed' for h in stat), '축복 상태 아이콘 핫영역')
    for h in stat:
        if h.get('owner') == 'player' and h['status'] in ('blessed', 'weak', 'melt', 'ember', 'strength'):
            poke(h)
            shot(f"1_player_{h['status']}")
    # 코인을 하나 고른 뒤 축복 호버 → "이 코인 앞면 x% → y%"
    rc = c.rects()
    hand = rc['hand'][0]
    c.click(hand['cx'], hand['cy'])
    time.sleep(0.3)
    for h in c.rects().get('hot', []):
        if h.get('kind') == 'status' and h.get('owner') == 'player' and h['status'] == 'blessed':
            poke(h)
            shot('2_blessed_with_selected_coin')
    # 손 코인 호버(확률 변화 한 줄)
    if MODE != 'touch':
        for i, hd in enumerate(rc['hand'][:5]):
            c.move(hd['cx'], hd['cy'])
            time.sleep(0.9)
            shot(f'3_hand_coin_{i}')
    # 적 호버(상태 줄)
    for h in c.rects().get('hot', []):
        if h.get('kind') == 'enemy':
            poke(h)
            shot('4_enemy_tip')
            break
    for h in c.rects().get('hot', []):
        if h.get('kind') == 'status' and str(h.get('owner', '')).startswith('e:') and h['status'] == 'weak':
            poke(h)
            shot('5_enemy_weak_status')
            break
    print('errors', c.errors[:5])
    print('FAILS', FAILS)
    b.close()
    sys.exit(1 if FAILS else 0)
