"""디버그: 프레임 N 화면 픽셀(px,py)의 월드점·광원 UV·광원 UV 가 가장 가까운 손 정점."""
import json, sys
sys.path.insert(0, 'tools/intro3d')
from playwright.sync_api import sync_playwright
from render_frames import open_page
n = int(sys.argv[1])
with sync_playwright() as p:
    br, pg, _ = open_page(p, 1920, 1080)
    for xy in sys.argv[2:]:
        x, y = map(int, xy.split(','))
        print(xy, json.dumps(pg.evaluate('([n,x,y]) => window.intro.debug.rayInfo(n,x,y)', [n, x, y])))
    br.close()
