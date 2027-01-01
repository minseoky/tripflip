"""FX82 캡처(2): 주머니 보기(5종 + 강화)·도감 상세. usage: docker run ... lunch-pw:1 python3 tools/fx82_codex.py [BASE]
결과: out/fx82/<pc1280|touch>_pouch5.png, <mode>_codex_<id>.png"""
import sys
import time
sys.path.insert(0, '/w/tools')
from playwright.sync_api import sync_playwright
from fx41_lib import S

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://localhost:8391')
OUT = '/w/out/fx82'
IDS = ['RAR_overdose', 'MOG_puffball', 'MOG_cap_shield', 'UNC_thermostat', 'COM_match_box']
SET = """async (ids) => {
  const tf = window.__tf; const run = tf.ctx.state.run;
  run.pouch = { ...run.pouch, cards: ids.map((id, i) => ({ inst: 'k' + (i + 1), id, up: { H: i % 2, T: i % 2 }, merged: false })), nextInst: ids.length + 1 };
  tf.scenes.go('pouchView'); await window.__ua.sleep(900);
}"""
PICK = """async (id) => {
  const t = window.__tf;
  t.ctx.state.codex({ coins: (t.ctx.viewContent || t.ctx.content).listCoins().map(c => c.id) });
  t.scenes.go('codex'); await window.__ua.sleep(700);
  return (t.ctx.viewContent || t.ctx.content).listCoins().map(c => c.id).indexOf(id);
}"""

with sync_playwright() as pw:
    br = pw.chromium.launch()
    for mode, w, h, touch in [('pc1280', 1280, 720, False), ('touch', 844, 390, True)]:
        ctx = br.new_context(viewport={'width': w, 'height': h}, has_touch=touch, is_mobile=touch, bypass_csp=True)
        s = S(ctx.new_page(), touch, BASE, OUT, 'x')
        s.boot()
        s.js("await __ua.newRun({act: 1}); await __ua.sleep(800);")
        s.page.evaluate(SET, IDS)
        time.sleep(0.5)
        for i in range(len(IDS)):
            cx, cy = 30 + i * 56 + 28, 94 + 30
            if touch:
                s.click(cx, cy, 0.6)
            else:
                s.move(cx, cy, 0.8)
            s.shot(f'{mode}_pouch5_{i}')
        for cid in IDS:
            idx = s.page.evaluate(PICK, cid)
            row, col = divmod(idx, 9)
            print(mode, cid, idx, row, col)
            r = s.page.evaluate("() => window.__ua.canvasRect()")
            k = r['w'] / 640
            # 격자: x 12 + 42*col + 21, y 131 + 42*(row - scroll)
            if row >= 6:
                s.page.mouse.move(r['x'] + 200 * k, r['y'] + 220 * k)
                for _ in range(row - 3):
                    s.page.mouse.wheel(0, 42 * k)
                    time.sleep(0.05)
                time.sleep(0.4)
                sc = s.page.evaluate("() => 0")
            y = 131 + 42 * min(row, 3 if row >= 6 else row)
            s.click(12 + 42 * col + 21, y + 0, 0.5)
            s.shot(f'{mode}_codex_{cid}')
        print(mode, 'errors', s.errs[:3])
        ctx.close()
    br.close()
