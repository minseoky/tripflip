"""FX39: 최종 보스(4막)를 처치 → (엔딩 컷 탭) → result 도달, 콘솔 오류 0, 루프가 살아 있음(프레임 진행) 검사.
usage: docker run --rm --network host -e BASE=http://127.0.0.1:8315 -v /home/agent/work/tripflip:/w -w /w lunch-pw:1 python3 tools/smoke_fx39.py [pc|touch] [relics|plain]
유물을 가진 런(v2 전용 유물 포함)이 기본이다 — 결과 화면이 v1 콘텐츠로 유물을 찾다 던지면 루프가 죽는다(FX39 원인)."""
import os
import sys
import time

sys.path.insert(0, '/w/tools')
from playwright.sync_api import sync_playwright
import c1_lib as L

MODE = 'touch' if len(sys.argv) > 1 and sys.argv[1] == 'touch' else 'pc'  # 릴리스 게이트는 URL 을 첫 인자로 넘긴다 → PC
RELICS = not (len(sys.argv) > 2 and sys.argv[2] == 'plain')
OUT = '/w/out/fx39'
os.makedirs(OUT, exist_ok=True)
FAILS = []

START = """
async ({hp, withRelics}) => {
  const tf = window.__tf; const ctx = tf.ctx;
  window.__tfStory = true;
  const rules = await import('/src/client/rules.js');
  const rm = await import('/src/shared/runmap.js');
  const c2 = ctx.contentV2; const v2 = await import('/src/shared/v2/index.js');
  let { run } = v2.createRun(c2, { seed: 7, speciesId: 'SP_glim', dose: 0 });
  const gm = rm.generateMap(c2, { act: 4, rngState: run.rng.map });
  run = { ...run, act: 4, map: gm.map, rng: { ...run.rng, map: gm.rngState } };
  run.hp = run.maxHp = 300;
  if (withRelics) {
    const only = c2.listRelics().map((r) => r.id).filter((id) => { try { ctx.contentV1.getRelic(id); return false; } catch { return true; } });
    run.relics = only.slice(0, 6);
  }
  const n = run.map.nodes.filter((x) => x.type === 'boss')[0];
  run.map.start.push(n.id);
  const r = rules.dispatchRun(c2, run, { type: 'selectNode', node: n.id });
  if (r.run.screen !== 'battle') return { ok: false, why: 'screen ' + r.run.screen };
  const b = r.run.battle;
  b.enemies.forEach((e) => { e.hp = Math.min(e.hp, hp); });
  ctx.state.commitRun(r.run);
  tf.scenes.go('battle', { events: r.battleEvents });
  return { ok: true, relics: r.run.relics, enemies: b.enemies.map((e) => e.id + ':' + e.hp + '/' + e.maxHp) };
}
"""


def check(cond, msg):
    print(('  ok  ' if cond else '  FAIL ') + msg, flush=True)
    if not cond:
        FAILS.append(msg)


with sync_playwright() as pw:
    b = pw.chromium.launch(args=['--autoplay-policy=no-user-gesture-required'])
    vp = {'width': 1280, 'height': 720} if MODE == 'pc' else {'width': 844, 'height': 390}
    kw = {'viewport': vp, 'bypass_csp': True}
    if MODE == 'touch':
        kw.update({'has_touch': True, 'is_mobile': True, 'device_scale_factor': 2})
    bctx = b.new_context(**kw)
    page = bctx.new_page()
    c = L.C1(page)
    c.boot()
    page.evaluate("() => window.__tf.state.patchSettings({ tutorialHints: false, tutorialDone: true, reduceFx: false })")
    r = page.evaluate(START, {'hp': 1, 'withRelics': RELICS})
    print(r, flush=True)
    check(r.get('ok'), '최종 보스 전투 시작')
    c.wait_ready()
    page.evaluate("() => { const c = window.__tf.c1; c.skip(); }")
    c.wait_idle()
    rc = c.rects()
    hand = rc['hand'][0]
    c.drag_up(hand['cx'], hand['cy'])
    c.wait_idle()
    time.sleep(0.5)
    rc = c.rects()
    c.click(rc['cashout']['cx'], rc['cashout']['cy'])
    # 승리 연출 → 컷(탭) → result
    scene = None
    for i in range(120):
        time.sleep(0.5)
        scene = page.evaluate("() => window.__tf.scenes.current() && window.__tf.scenes.current().id")
        if scene == 'cutscene':
            px, py = c.pt(320, 180)
            page.mouse.click(px, py)
        if scene == 'result' and page.evaluate("() => window.__tf.scenes.current().scene.debug.t") > 30:
            break
    check(scene == 'result', f'result 도달(현재 {scene})')
    # 루프 생존: 결과 틱이 계속 오른다
    t1 = page.evaluate("() => window.__tf.scenes.current().scene.debug.t")
    time.sleep(1.0)
    t2 = page.evaluate("() => window.__tf.scenes.current().scene.debug.t")
    check(t2 > t1, f'결과 화면 프레임 진행({t1}→{t2})')
    page.screenshot(path=f'{OUT}/{MODE}_result.png')
    errs = [e for e in c.errors if 'favicon' not in e]
    check(not errs, f'콘솔 오류 0 {errs[:3]}')
    # 가짜 예외 주입: render 가 던지면 루프는 살아 있고 3프레임 뒤 안전 화면으로 폴백
    page.evaluate("() => { const e = window.__tf.scenes.current(); e.scene.render = () => { throw new Error('inject'); }; }")
    time.sleep(1.0)
    scene = page.evaluate("() => window.__tf.scenes.current().id")
    check(scene == 'safe', f'렌더 예외 3연속 → 안전 화면(현재 {scene})')
    page.screenshot(path=f'{OUT}/{MODE}_safe.png')
    c.click(320, 244)
    time.sleep(1.0)
    check(page.evaluate("() => window.__tf.scenes.current().id") == 'hub', '안전 화면 「로비로」 → hub')
    print('FAILS', FAILS)
    b.close()
    sys.exit(1 if FAILS else 0)
