"""INTRO4A 임시: _4a_harness.html 로 손 비교 캡처. docker lunch-pw:1 안에서 실행.
usage: python3 tools/intro3d/_4a_render.py OUTDIR [which=cur,xr] [poses=open,fist,grip] [view=dorsal3q]"""
import base64, mimetypes, os, sys
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
HOST = 'http://intro3d.local'
ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
out = os.path.join(ROOT, sys.argv[1])
whichs = (sys.argv[2] if len(sys.argv) > 2 else 'cur,xr').split(',')
poses = (sys.argv[3] if len(sys.argv) > 3 else 'open,fist,grip').split(',')
view = sys.argv[4] if len(sys.argv) > 4 else 'dorsal3q'
os.makedirs(out, exist_ok=True)


def serve(route):
    path = route.request.url[len(HOST):].split('?')[0]
    fp = os.path.normpath(os.path.join(ROOT, path.lstrip('/')))
    if not fp.startswith(ROOT) or not os.path.isfile(fp):
        route.fulfill(status=404, body='nf'); return
    ct = mimetypes.guess_type(fp)[0] or 'application/octet-stream'
    if fp.endswith('.js'): ct = 'text/javascript'
    route.fulfill(status=200, body=open(fp, 'rb').read(), headers={'content-type': ct, 'cache-control': 'no-store'})


with sync_playwright() as p:
    br = p.chromium.launch(args=ARGS)
    pg = br.new_page(viewport={'width': 1920, 'height': 1080})
    logs = []
    pg.on('console', lambda m: logs.append(f'[{m.type}] {m.text}'))
    pg.on('pageerror', lambda e: logs.append(f'[pageerror] {e}'))
    pg.route(HOST + '/**', serve)
    pg.goto(HOST + '/tools/intro3d/_4a_harness.html')
    try:
        pg.wait_for_function('window.ready', timeout=90000)
    except Exception:
        print('\n'.join(logs)); raise
    print(pg.evaluate('JSON.stringify(window.xrInfo)'))
    for w in whichs:
        for po in poses:
            for res in ('lofi', 'hd'):
                url = pg.evaluate('([a,b,c,d]) => window.shot(a,b,c,d)', [w, po, res, view])
                fn = os.path.join(out, f'{w}_{po}_{res}_{view}.png')
                open(fn, 'wb').write(base64.b64decode(url.split(',', 1)[1]))
                print(fn)
    br.close()
    bad = [l for l in logs if 'error' in l.lower()]
    print('\n'.join(bad[:20]))
