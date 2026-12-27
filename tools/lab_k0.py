"""K0 라이브러리 시각 검수(랩): AlienActor 동작·코인 프레임·이펙트 시트·팝업·위젯을 한 화면에 모아 캡처한다.
사용: docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/lab_k0.py"""
import os
import time
from playwright.sync_api import sync_playwright

BASE = os.environ.get('BASE', 'http://localhost:8231')
OUT = '/w/out/k0' if os.path.isdir('/w') else os.path.abspath('out/k0')
os.makedirs(OUT, exist_ok=True)

LAB = """
async () => {
  const { AlienActor } = await import('/src/client/gfx/aliens.js');
  const { drawCoin, drawCoinTip } = await import('/src/client/gfx/coins.js');
  const { drawBackground, drawNumber, drawAsset, drawPanel } = await import('/src/client/gfx/sprites.js');
  const { drawText, C } = await import('/src/client/text.js');
  const { createUi } = await import('/src/client/gfx/widgets.js');
  const ctx = window.__tf.ctx;
  const make = () => {
    let actors = []; let t = 0; let ui;
    return {
      enter() {
        ui = createUi(ctx);
        const spec = [['alien_slime_slot', 70, 0], ['alien_chroma_wisp', 190, 1], ['boss_slime_croupier', 320, 2], ['species_glim', 450, 3], ['alien_mush_knight', 570, 4]];
        actors = spec.map(([id, x, s]) => new AlienActor({ id, x, y: 150, scale: 1, seed: s + 1 }));
        window.__lab = { actors, ctx, restart() { actors.forEach((a) => { a.dead = false; a.fx = null; a.particles = null; }); } };
        ui.button({ x: 10, y: 330, w: 60, h: 24, label: '확인' });
        ui.slider({ x: 90, y: 332, w: 120, h: 14, value: 0.6 });
        ui.toggle({ x: 230, y: 328, label: '토글', value: true });
        ui.tabs({ x: 320, y: 330, items: [{ id: 'a', label: '가' }, { id: 'b', label: '나' }], active: 0 });
      },
      update() { t++; actors.forEach((a) => a.update()); ui.update(); },
      render(g) {
        drawBackground(g, 'bg_act1', ctx.cycle.clock, { reduceFx: false });
        g.globalAlpha = 0.4; g.fillStyle = '#05030f'; g.fillRect(0, 0, 640, 360); g.globalAlpha = 1;
        actors.forEach((a) => a.draw(g));
        // 코인 13프레임
        const v = ctx.content.coinView({ id: 'BAS_jab', up: { H: 1, T: 0 } });
        v.up = { H: 1, T: 0 };
        for (let k = 0; k < 13; k++) drawCoin(g, v, { x: 8 + k * 36, y: 170, frame: k, clock: ctx.cycle.clock });
        const e = ctx.content.coinView({ id: 'BAS_jab' });
        drawCoin(g, e, { x: 8, y: 210, frame: 0, selected: true, scale: 1 });
        drawCoin(g, e, { x: 48, y: 210, frame: 0, disabled: true });
        const ed = ctx.content.coinView({ id: 'GLM_wish_bell' });
        drawCoin(g, ed, { x: 88, y: 210, frame: 0, clock: ctx.cycle.clock });
        drawCoin(g, ed, { x: 128, y: 210, frame: 3, clock: ctx.cycle.clock });
        drawCoin(g, e, { x: 168, y: 210, frame: 0, scale: 2 });
        // 숫자 폰트
        drawNumber(g, '123+45', 260, 214, { sheet: 'fx_num_dmg' });
        drawNumber(g, '×1.5', 260, 226, { sheet: 'fx_num_luck' });
        drawNumber(g, '-8', 320, 214, { sheet: 'fx_num_heal', scale: 2 });
        // 이펙트 시트 첫 프레임들
        ['fx_spark', 'fx_impact', 'fx_ring', 'fx_shockwave', 'fx_burst_kaleido', 'fx_guard', 'fx_heal', 'fx_toss_edge'].forEach((id, i) => drawAsset(g, id, 380 + (i % 4) * 60, 192 + Math.floor(i / 4) * 50, { frame: 2, anchor: 'center' }));
        ui.render(g);
        drawCoinTip(g, e, { x: 400, y: 262, w: 32, h: 32 }, { odds: { pH: 70, pE: 2 }, prefer: 'above' });
      },
      onInput(ev) { ui.onInput(ev); },
    };
  };
  ctx.scenes.register('lab', make);
  ctx.scenes.go('lab');
  return true;
}
"""

with sync_playwright() as p:
    b = p.chromium.launch()
    page = b.new_context(viewport={'width': 1280, 'height': 720}, bypass_csp=True).new_page()
    logs = []
    page.on('console', lambda m: logs.append(m.text) if m.type == 'error' else None)
    page.on('pageerror', lambda e: logs.append(str(e)))
    page.goto(f'{BASE}/?debug=1&rules=1')
    page.wait_for_function('() => window.__tfReady === true', timeout=20000)
    time.sleep(1.0)
    page.evaluate(LAB)
    time.sleep(0.8)
    page.screenshot(path=f'{OUT}/lab_idle.png')
    # 피격·공격·사망·소환
    page.evaluate("() => { const a = window.__lab.actors; a[0].hit({dir:1}); a[1].attack({dir:1}); a[2].die({}); a[3].guard(); a[4].summon(); }")
    for i, d in enumerate((0.03, 0.08, 0.15, 0.35, 0.6)):
        time.sleep(d)
        page.screenshot(path=f'{OUT}/lab_fx{i}.png')
    time.sleep(1.0)
    page.screenshot(path=f'{OUT}/lab_after.png')
    print('errors', logs)
    b.close()
