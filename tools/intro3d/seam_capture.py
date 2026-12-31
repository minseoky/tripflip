"""INTRO3C 이음 기준 캡처: 게임의 인트로 2D 카드(영상 다음 화면 = intro.scenes[1], bg_act1 + T4)를 읽기 전용으로 띄워 찍는다.
게임 코드·데이터 변경 없음 — 실행 중인 서버(DEV_MODE)에 붙어 runstart → cutscene 을 연 뒤 카드마다 캔버스를 캡처.
출력: out/intro3/seam/card_<i>_1280x720.png(뷰포트 그대로) · card_<i>_640.png(게임 논리 격자 640×360 최근접 — 이음 수치용)
usage(서버: PORT=8391 HOST=127.0.0.1 STORE_DIR=/tmp/intro3c_store DEV_MODE=1 COOKIE_SECURE=false node src/server/server.js):
  docker run --rm --network host --cpus=1 -v /home/agent/work/tripflip:/w -w /w lunch-pw:1 python3 tools/intro3d/seam_capture.py http://127.0.0.1:8391
"""
import os
import sys
import time

sys.path.insert(0, '/w/tools' if os.path.isdir('/w') else 'tools')
from playwright.sync_api import sync_playwright  # noqa: E402
from fx41_lib import S, ROOT  # noqa: E402

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://127.0.0.1:8391')
OUT = f'{ROOT}/out/intro3/seam'
os.makedirs(OUT, exist_ok=True)

with sync_playwright() as p:
    br = p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    page = br.new_page(viewport={'width': 1280, 'height': 720})
    s = S(page, False, BASE, OUT, 'seam')
    s.boot()
    page.evaluate("() => { window.__tfStory = true; window.__tf.state.patchSettings({ tutorialSeen: {} }); }")
    page.evaluate("""async () => { const tf = window.__tf; const ctx = tf.ctx; const m = await import('/src/client/scenes/runstart.js');
      const rules = await import('/src/client/rules.js'); const r0 = rules.createRun(null, { seed: 5, speciesId: 'SP_glim', dose: 0, rulesVersion: 2 }, ctx);
      const run = r0.run || r0; ctx.state.commitRun(run); m.goRunStart(ctx, run); }""")
    page.mouse.move(1279, 719)   # 커서가 캔버스 그림에 찍히지 않게
    for i in range(4):
        time.sleep(2.2)
        page.mouse.move(1279, 719)
        time.sleep(0.2)
        f = f'{OUT}/card_{i}_1280x720.png'
        page.screenshot(path=f)
        s.click(320, 180, 0.3)
        page.mouse.move(1279, 719)
    print('errors', s.errs[:5], flush=True)
    br.close()

from PIL import Image  # noqa: E402
for i in range(4):
    f = f'{OUT}/card_{i}_1280x720.png'
    if os.path.exists(f):
        Image.open(f).convert('RGB').resize((640, 360), Image.NEAREST).save(f'{OUT}/card_{i}_640.png')
print('ok', OUT)
