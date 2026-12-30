"""디버그: 프레임 N 을 기본 / 손 그림자만 숨김 으로 렌더해 out/intro1/probe/sh_*.png 저장."""
import base64, os, sys
sys.path.insert(0, 'tools/intro3d')
from playwright.sync_api import sync_playwright
from render_frames import open_page, GRAB
n = int(sys.argv[1]); tag = sys.argv[2] if len(sys.argv) > 2 else ''; os.makedirs('out/intro1/probe', exist_ok=True)
with sync_playwright() as p:
    br, pg, _ = open_page(p, 1920, 1080)
    for name, js in [('sh_base', '0'), ('sh_nohand', "window.intro.debug.hidden.add('hand')")]:
        pg.evaluate(js)
        r = pg.evaluate(GRAB, n)
        open(f'out/intro1/probe/{name}{tag}.png', 'wb').write(base64.b64decode(r['url'].split(',', 1)[1]))
    br.close()
