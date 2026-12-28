# 열기 배지 시트(0~10 × sm/md/lg, 일렁임 프레임 포함)를 서버의 실제 모듈로 그려 캡처한다. usage(컨테이너): python3 tools/fx21_sheet.py out/fx21/sheet.png [scale]
import sys
from playwright.sync_api import sync_playwright
out = sys.argv[1]
S = int(sys.argv[2]) if len(sys.argv) > 2 else 4
js = """async (S) => {
  const h = await import('/src/client/gfx/heaticon.js');
  const c = document.createElement('canvas'); c.width = 12 * 24 + 8; c.height = 100; c.style.cssText = `background:#1d1446;image-rendering:pixelated;width:${c.width * S}px;height:${c.height * S}px`;
  document.body.style.margin = '0'; document.body.innerHTML = ''; document.body.appendChild(c);
  const g = c.getContext('2d'); g.fillStyle = '#1d1446'; g.fillRect(0, 0, c.width, c.height);
  let y = 2;
  for (const sz of ['sm', 'md', 'lg']) {
    for (let n = 0; n <= 10; n++) h.drawHeatBadge(g, 4 + n * 24, y, sz, n, { reduce: true });
    h.drawHeatBadge(g, 4 + 11 * 24, y, sz, null, { reduce: true });
    y += h.SIZES[sz].h + 3;
  }
  for (let n = 7; n <= 10; n++) h.drawHeatBadge(g, 4 + (n - 7) * 24, y, 'md', n, { t: 14 });
  return 'ok';
}"""
with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={'width': (12 * 24 + 8) * S, 'height': 100 * S})
    pg.on('pageerror', lambda e: print('pageerror', e))
    pg.goto('http://127.0.0.1:8284/')
    pg.wait_for_timeout(500)
    print(pg.evaluate(js, S))
    pg.screenshot(path=out)
    b.close()
