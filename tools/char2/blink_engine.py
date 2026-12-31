"""CHAR2: 게임 엔진의 AlienActor 로 글림·무그·카라파스를 열림/깜빡임(blinkT=3)으로 그려 비교(실제 로드된 에셋·STAR_EYED_IDS 연결 확인).
usage: docker run --rm --network host -v /home/agent/work/tripflip:/w -w /w lunch-pw:1 python3 tools/char2/blink_engine.py http://127.0.0.1:8385 → out/char2/blink_engine.png
"""
import base64
import os
import sys
import time

sys.path.insert(0, '/w/tools' if os.path.isdir('/w') else 'tools')
from playwright.sync_api import sync_playwright  # noqa: E402
from fx41_lib import S, ROOT  # noqa: E402

BASE = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://127.0.0.1:8385')
JS = """
async () => {
  const { AlienActor } = await import('/src/client/gfx/aliens.js');
  const ids = ['species_glim', 'species_moog', 'species_carapace'];
  const out = [];
  for (const id of ids) {
    for (const blink of [0, 3]) {
      const c = document.createElement('canvas'); c.width = 160; c.height = 160;
      const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
      g.fillStyle = '#120a2a'; g.fillRect(0, 0, 160, 160);
      const a = new AlienActor({ id, x: 80, y: 150, scale: 2, seed: 1, shadow: false });
      a.update();
      a.blinkT = blink; a.blinkIn = 9999;
      a.draw(g);
      out.push({ id, blink, eyes: a.analysis.eyes.length, url: c.toDataURL('image/png') });
    }
  }
  return out;
}
"""


def compose():
    from PIL import Image
    sheet = Image.new('RGB', (160 * 6, 160))
    for i in range(6):
        sheet.paste(Image.open(f'{ROOT}/out/char2/_be_{i}.png').convert('RGB'), (i * 160, 0))
    sheet.resize((sheet.width * 2, sheet.height * 2), Image.NEAREST).save(f'{ROOT}/out/char2/blink_engine.png')
    print('composed')


def main():
    with sync_playwright() as p:
        br = p.chromium.launch()
        ctx = br.new_context(viewport={'width': 1280, 'height': 720}, bypass_csp=True)
        ctx.add_init_script('window.__tfStory = true; window.__tfTutorial = true')
        page = ctx.new_page()
        s = S(page, False, BASE, f'{ROOT}/out/char2', 'pc')
        s.boot()
        time.sleep(2.5)  # 에셋 로드
        res = page.evaluate(JS)
        for i, r in enumerate(res):  # 합성은 호스트에서(컨테이너에 PIL 없음): python3 tools/char2/blink_engine.py --compose
            open(f'{ROOT}/out/char2/_be_{i}.png', 'wb').write(base64.b64decode(r['url'].split(',')[1]))
            print(r['id'], 'blink', r['blink'], 'eyes', r['eyes'])
        print('errors', s.errs)
        br.close()


if __name__ == '__main__':
    compose() if '--compose' in sys.argv else main()
