# usage (lunch-pw 컨테이너): python3 tools/fx21_crop.py in.png out.png x y w h scale  — 페이지 픽셀 좌표 영역을 최근접 확대(PIL 이 없어 브라우저로 자른다)
import sys, os
from playwright.sync_api import sync_playwright
a = sys.argv
src, dst = os.path.abspath(a[1]), a[2]
x, y, w, h, s = map(int, a[3:8])
html = f'<body style="margin:0;background:#000"><div style="width:{w*s}px;height:{h*s}px;overflow:hidden;position:relative"><img src="file://{src}" style="position:absolute;left:{-x*s}px;top:{-y*s}px;image-rendering:pixelated;width:auto;transform-origin:0 0;transform:scale({s})"></div></body>'
open('/tmp/fx21_crop.html', 'w').write(html)
with sync_playwright() as p:
    b = p.chromium.launch(args=['--allow-file-access-from-files'])
    pg = b.new_page(viewport={'width': w * s, 'height': h * s})
    pg.goto('file:///tmp/fx21_crop.html')
    pg.wait_for_timeout(200)
    pg.screenshot(path=dst)
    b.close()
