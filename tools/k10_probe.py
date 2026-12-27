"""K10 임시 프로브: 결과 화면 해금 카드 호버, 종족 선택 라벨 줄바꿈, 도움말 패널 위치."""
import os
import sys
import time
from playwright.sync_api import sync_playwright

os.environ['BASE'] = 'http://localhost:8242'
sys.path.insert(0, '/w/tools')
import k2_lib  # noqa: E402
from k2_lib import K2  # noqa: E402

k2_lib.OUT = '/w/out/k10'
RESULT_JS = """
async () => {
  const tf = window.__tf; const ctx = tf.ctx;
  const rr = await import('/src/shared/run.js');
  let { run } = rr.createRun(ctx.content, { seed: 5, speciesId: 'SP_glim', dose: 0 });
  run = { ...run, outcome: 'victory', stats: { ...run.stats, floors: 10 } };
  ctx.state.commitRun(run);
  tf.scenes.go('result', { run });
}
"""
with sync_playwright() as p:
    b = p.chromium.launch()
    page = b.new_context(viewport={'width': 1280, 'height': 720}, bypass_csp=True).new_page()
    k = K2(page)
    k.boot()
    page.evaluate(RESULT_JS)
    time.sleep(6.5)
    k.click(320, 150, wait=0.3)
    time.sleep(2.0)
    k.shot('probe_result')
    for i in range(4):
        x = 104 + i * 132 + 60
        k.move(x - 10, 296)
        time.sleep(0.05)
        k.move(x, 300)
        time.sleep(0.7)
        k.shot(f'probe_result_card{i}')
    page.evaluate("() => window.__tf.scenes.go('speciesSelect')")
    time.sleep(1.0)
    k.move(200, 232)
    time.sleep(0.2)
    k.move(205, 233)
    time.sleep(0.7)
    k.shot('probe_sel_pouch')
    page.evaluate("() => window.__tf.scenes.go('help')")
    time.sleep(1.0)
    k.move(200, 215)
    time.sleep(0.2)
    k.move(210, 217)
    time.sleep(0.8)
    k.shot('probe_help')
    print(k.errors[:3])
    b.close()
