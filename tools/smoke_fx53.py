"""FX53 스모크: 막 내 층 표기 — 허브 이어하기 카드 "2막 2층", 결과 소제목 "2막 2층 (누적 12층)".
사용: bash tools/fx53_srv.sh start (8336)  →  docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/smoke_fx53.py [BASE] [pc|touch]
캡처: out/fx53/*.png"""
import os
import sys
import time
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8336'
MODE = sys.argv[2] if len(sys.argv) > 2 else 'pc'
os.environ['BASE'] = BASE
sys.path.insert(0, '/w/tools') if os.path.isdir('/w') else sys.path.insert(0, 'tools')
import c1_lib as L  # noqa: E402

OUT = '/w/out/fx53' if os.path.isdir('/w') else os.path.abspath('out/fx53')
os.makedirs(OUT, exist_ok=True)
VP = {'width': 1280, 'height': 720} if MODE == 'pc' else {'width': 844, 'height': 390}

MAKE = """
async (defeat) => {
  const tf = window.__tf; const ctx = tf.ctx; const c2 = ctx.contentV2;
  const v2 = await import('/src/shared/v2/index.js');
  let { run } = v2.createRun(c2, { seed: 21, speciesId: 'SP_glim', dose: 0 });
  const d = v2.debugReward(c2, run, 'boss').run;
  const r = v2.dispatchRun(c2, d, { type: 'proceed' }).run;
  const n = r.map.nodes.find((q) => q.row === 2);
  r.nodeId = n.id; r.stats.floors = 12;
  if (defeat) { r.outcome = 'defeat'; r.hp = 0; ctx.state.run = r; tf.scenes.go('result', { run: r }); }
  else { ctx.state.commitRun(r); tf.scenes.go('hub'); }
  return v2.summarizeRun(c2, r).actFloor;
}
"""

with sync_playwright() as pw:
    b = pw.chromium.launch()
    kw = {'viewport': VP, 'bypass_csp': True}
    if MODE == 'touch':
        kw.update({'has_touch': True, 'is_mobile': True, 'device_scale_factor': 2})
    page = b.new_context(**kw).new_page()
    c = L.C1(page)
    c.boot()
    for name, defeat in (('hub', False), ('result', True)):
        print(name, 'actFloor', page.evaluate(MAKE, defeat), flush=True)
        time.sleep(2.5)
        page.screenshot(path=f'{OUT}/{MODE}_{name}.png')
    b.close()
