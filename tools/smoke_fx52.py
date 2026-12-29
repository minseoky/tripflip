"""FX52 스모크: 막 전환 직후 지도 — 길 요약 패널·소개 동안 포인터 이어받기·클릭한 노드의 실제 적 == 예고.
사용: bash tools/fx52_srv.sh start (8335)  →  docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/smoke_fx52.py [BASE] [pc|touch]
캡처: out/fx52/*.png"""
import os
import sys
import time
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8335'
MODE = sys.argv[2] if len(sys.argv) > 2 else 'pc'
os.environ['BASE'] = BASE
sys.path.insert(0, '/w/tools') if os.path.isdir('/w') else sys.path.insert(0, 'tools')
import c1_lib as L  # noqa: E402

OUT = '/w/out/fx52' if os.path.isdir('/w') else os.path.abspath('out/fx52')
os.makedirs(OUT, exist_ok=True)
VP = {'width': 1280, 'height': 720} if MODE == 'pc' else {'width': 844, 'height': 390}
checks = []


def check(name, ok, extra=''):
    checks.append(bool(ok))
    print(('PASS ' if ok else 'FAIL ') + name + (f'  {extra}' if extra else ''), flush=True)


ACT2 = """
async (seed) => {
  const tf = window.__tf; const ctx = tf.ctx; const c2 = ctx.contentV2;
  const v2 = await import('/src/shared/v2/index.js');
  let { run } = v2.createRun(c2, { seed, speciesId: 'SP_glim', dose: 0 });
  const d = v2.debugReward(c2, run, 'boss').run;
  const r = v2.dispatchRun(c2, d, { type: 'proceed' }).run;
  ctx.state.commitRun(r);
  tf.scenes.go('runMap');
  return r.map.start.map((id) => { const n = r.map.nodes.find((x) => x.id === id); return { id, type: n.type, enc: n.encounter ? n.encounter.map((e) => c2.getEnemy(e).name) : null }; });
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
    js = page.evaluate
    sx = sy = min(VP['width'] / 640, VP['height'] / 360)  # 레터박스: 가운데 정렬
    ox = (VP['width'] - 640 * sx) / 2
    oy = (VP['height'] - 360 * sy) / 2
    for seed in (11, 12, 13):
        start = js(ACT2, seed)
        print('start', start, flush=True)
        time.sleep(1.0)
        page.screenshot(path=f'{OUT}/{MODE}_s{seed}_intro.png')
        pos = js("""async () => { const m = await import('/src/client/runscreens/model.js'); const r = window.__tf.ctx.state.run;
          const pl = m.placeMap(r.map); return r.map.start.map((id) => pl.pos[id]); }""")
        last = len(start) - 1
        px, py = ox + pos[last]['x'] * sx, oy + pos[last]['y'] * sy
        if MODE == 'pc':
            page.mouse.move(px - 30, py)  # 소개 동안 커서를 마지막 노드 위로 옮겨 둔다(예전엔 삼켜졌다)
            page.mouse.move(px, py)
        time.sleep(5.2)
        page.screenshot(path=f'{OUT}/{MODE}_s{seed}_after_intro.png')
        for i in [seed % len(start)]:  # 시드마다 다른 노드를 눌러 시작한 전투의 적이 예고와 같은지
            x, y = ox + pos[i]['x'] * sx, oy + pos[i]['y'] * sy
            enc = start[i]['enc']
            if enc is None:
                continue
            if MODE == 'pc':
                page.mouse.move(x, y)
                time.sleep(0.4)
                page.screenshot(path=f'{OUT}/{MODE}_s{seed}_hover{i}.png')
                page.mouse.click(x, y)
            else:
                page.touchscreen.tap(x, y)
            time.sleep(1.2)
            got = js("""() => { const r = window.__tf.ctx.state.run; return r.battle ? r.battle.enemies.map((e) => window.__tf.ctx.contentV2.getEnemy(e.id).name) : null; }""")
            check(f'seed{seed} node{i} 예고 == 실제', got == enc, f'{enc} vs {got}')
    print('checks', sum(checks), '/', len(checks))
    b.close()
