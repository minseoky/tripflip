"""K2 이펙트·아이콘 시트 확인(일회성): 에셋 전 프레임을 줄마다 나열한다."""
import json
import os
import time
from playwright.sync_api import sync_playwright

BASE = os.environ.get('BASE', 'http://localhost:8232')
OUT = '/w/out/k2' if os.path.isdir('/w') else os.path.abspath('out/k2')

LAB = """
async (ids) => {
  const { drawAsset, assetInfo } = await import('/src/client/gfx/sprites.js');
  const { drawText, C } = await import('/src/client/text.js');
  const ctx = window.__tf.ctx;
  const make = () => ({
    enter() {}, update() {},
    render(g) {
      g.fillStyle = '#1d1446'; g.fillRect(0, 0, 640, 360);
      let y = 4;
      for (const id of ids) {
        const info = assetInfo(id);
        drawText(g, id, 2, y, { font: 'sm', color: C.white });
        let x = 100;
        const sc = info.w <= 16 ? 2 : 1;
        for (let f = 0; f < Math.min(info.frames, 16); f++) {
          drawAsset(g, id, x, y, { frame: f, scale: sc });
          x += info.w * sc + 2;
          if (x > 620) break;
        }
        y += Math.max(12, info.h * sc + 2);
      }
    },
    onInput() {},
  });
  ctx.scenes.register('lab2', make);
  ctx.scenes.go('lab2');
}
"""
GROUPS = [
    ['fx_spark', 'fx_impact', 'fx_ring', 'fx_coin_trail', 'fx_toss_spark', 'fx_toss_lucky', 'fx_guard', 'fx_heal', 'fx_toss_dust', 'fx_number_bg'],
    ['fx_toss_edge', 'fx_glitch_shards', 'fx_aura_trip1', 'fx_aura_trip2', 'fx_aura_trip3', 'fx_dissolve_mask', 'fx_portal'],
    ['fx_shockwave', 'fx_burst_kaleido', 'fx_badtrip', 'fx_coin_shadow'],
    ['icon_intent_attack', 'icon_intent_defend', 'icon_intent_buff', 'icon_intent_debuff', 'icon_intent_vibe', 'icon_intent_summon', 'icon_intent_unknown', 'icon_intent_stun',
     'icon_intent_attack_heavy', 'icon_intent_luck_down', 'icon_intent_jinx', 'icon_intent_hex', 'icon_intent_glitch', 'icon_intent_tilt', 'icon_intent_special',
     'icon_res_shard', 'icon_res_mojo', 'icon_res_luck', 'icon_res_trip', 'icon_res_call', 'icon_res_pouch', 'icon_res_discard', 'icon_res_exhaust', 'icon_face_h', 'icon_face_t', 'icon_face_e'],
]
with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 1280, 'height': 720}, bypass_csp=True)
    page = ctx.new_page()
    page.on('pageerror', lambda e: print('pageerror', e))
    page.goto(f'{BASE}/?debug=1&rules=1')
    page.wait_for_function('() => window.__tfReady === true', timeout=20000)
    time.sleep(3)
    for i, ids in enumerate(GROUPS):
        page.evaluate(LAB, ids)
        time.sleep(0.5)
        page.screenshot(path=f'{OUT}/lab_fx_{i}.png')
    b.close()
