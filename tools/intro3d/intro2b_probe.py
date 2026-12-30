"""INTRO2B 디버그: 전역 저해상도에서 프레임 N 을 물체 하나씩 숨기며 렌더 → out/intro2b/probe/hide_<id>.png
(분석은 호스트: python3 tools/intro3d/intro2b_compare.py 등). 도커에는 PIL 이 없어 저장만 한다.
usage: bash tools/intro3d/pw.sh tools/intro3d/intro2b_probe.py N GH"""
import base64, os, sys
sys.path.insert(0, 'tools/intro3d')
from playwright.sync_api import sync_playwright
from render_frames import open_page, GRAB
n, gh = int(sys.argv[1]), int(sys.argv[2])
d = 'out/intro2b/probe'; os.makedirs(d, exist_ok=True)
def save(pg, name):
    r = pg.evaluate(GRAB, n)
    open(f'{d}/hide_{name}.png', 'wb').write(base64.b64decode(r['url'].split(',', 1)[1]))
with sync_playwright() as p:
    br, pg, _ = open_page(p, 1920, 1080, 1.5, f'&gh={gh}')
    ids = pg.evaluate('Object.keys(window.intro.debug.byId)') + ['hand', 'drops']
    save(pg, '_base')
    for i in ids:
        pg.evaluate('(i) => { window.intro.debug.hidden.clear(); window.intro.debug.hidden.add(i); }', i)
        save(pg, i)
    br.close()
