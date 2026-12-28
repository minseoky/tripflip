"""FX28 캡처: 보스(크루피에)를 단계 임계 바로 위 체력으로 시작 → 코인 하나 던져 "전환 임박" 칩 → 정산 → 전환 턴(행동 건너뜀) → 다음 턴 예고.
usage: docker run --rm --network host -e BASE=http://127.0.0.1:8301 -v /home/agent/work/tripflip:/w -w /w lunch-pw:1 python3 tools/smoke_fx28.py [pc|touch]
캡처: out/fx28/<mode>_*.png (Read 로 눈으로 확인)."""
import os
import sys
import time

sys.path.insert(0, '/w/tools')
from playwright.sync_api import sync_playwright
import c1_lib as L

MODE = sys.argv[1] if len(sys.argv) > 1 else 'pc'
OUT = '/w/out/fx28'
os.makedirs(OUT, exist_ok=True)
FAILS = []

START = """
async ({hp}) => {
  const tf = window.__tf; const ctx = tf.ctx;
  const rules = await import('/src/client/rules.js');
  const c2 = ctx.contentV2; const v2 = await import('/src/shared/v2/index.js');
  let { run } = v2.createRun(c2, { seed: 7, speciesId: 'SP_glim', dose: 0 });
  run.hp = run.maxHp = 300;
  const n = run.map.nodes.filter((x) => x.type === 'boss')[0];
  run.map.start.push(n.id);
  const r = rules.dispatchRun(c2, run, { type: 'selectNode', node: n.id });
  if (r.run.screen !== 'battle') return { ok: false, why: 'screen ' + r.run.screen };
  const b = r.run.battle;
  b.enemies[0].hp = Math.min(b.enemies[0].maxHp, hp);
  ctx.state.commitRun(r.run);
  tf.scenes.go('battle', { events: r.battleEvents });
  return { ok: true, enemies: b.enemies.map((e) => e.id + ':' + e.hp + '/' + e.maxHp) };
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

    r = page.evaluate(START, {'hp': 48})
    print(r, flush=True)
    check(r.get('ok'), '보스 전투 시작')
    c.wait_ready()
    page.evaluate("() => { const c = window.__tf.c1; c.skip(); }")
    c.wait_idle()
    time.sleep(0.5)
    shot('0_start')
    # 코인 하나를 끌어 올려 던진다(앞·뒤 어느 쪽이든 3~6 피해라 임계를 넘는다)
    rc = c.rects()
    hand = rc['hand'][0]
    c.drag_up(hand['cx'], hand['cy'])
    c.wait_idle()
    time.sleep(0.6)
    st = c.state()
    print({k: st[k] for k in ('table', 'turn', 'heat')}, [e['view'] for e in st['enemies']], flush=True)
    shot('1_imminent')
    tip = None
    rc = c.rects()
    for h in rc.get('hot', []):
        if h.get('kind') == 'intent':
            c.move(h['x'] + h['w'] // 2, h['y'] + h['h'] // 2)
            time.sleep(0.5)
            shot('1b_intent_tip')
            break
    rc = c.rects()
    c.click(rc['cashout']['cx'], rc['cashout']['cy'])
    # 전환 연출 → 전환 턴(행동 건너뜀) → 다음 턴 시작까지 몇 장
    for i, w in enumerate((0.6, 0.8, 0.8, 1.0)):
        time.sleep(w)
        shot(f'2_settle_{i}')
    c.wait_idle()
    time.sleep(0.8)
    st = c.state()
    print('after', {k: st[k] for k in ('turn', 'hp')}, [(e['id'], e['hp'], e['phase'], e['view']) for e in st['enemies']], flush=True)
    check(st['hp'] == 300, '전환 턴에 보스가 피해를 주지 않았다(체력 300 유지)')
    check(any(e['phase'] == 1 for e in st['enemies']), '2단계로 전환')
    shot('3_next_turn_intent')
    print('FAILS', FAILS)
    b.close()
    sys.exit(1 if FAILS else 0)
