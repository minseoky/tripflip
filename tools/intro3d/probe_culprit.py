"""디버그: 프레임 N 을 물체 하나씩 숨기며 렌더해 out/intro1/probe/<id>.png 로 저장(분석은 호스트 probe_diff.py).
usage: bash tools/intro3d/pw.sh tools/intro3d/probe_culprit.py N"""
import base64, os, sys
sys.path.insert(0, 'tools/intro3d')
from playwright.sync_api import sync_playwright
from render_frames import open_page, GRAB
n = int(sys.argv[1]); os.makedirs('out/intro1/probe', exist_ok=True)
def save(pg, name):
    r = pg.evaluate(GRAB, n)
    open(f'out/intro1/probe/{name}.png', 'wb').write(base64.b64decode(r['url'].split(',', 1)[1]))
with sync_playwright() as p:
    br, pg, _ = open_page(p, 1920, 1080)
    ids = pg.evaluate('Object.keys(window.intro.debug.byId)') + ['hand', 'drops']
    save(pg, '_base')
    for i in ids:
        pg.evaluate('(i) => { window.intro.debug.hidden.clear(); window.intro.debug.hidden.add(i); }', i)
        save(pg, i)
    br.close()
