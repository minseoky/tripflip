"""VER2b: 기존 캡처 스크립트를 다른 뷰포트로 돌리고 결과를 out/ver2b/<WxH>/ 아래로 옮겨 쓴다(원래 FX 증거를 덮지 않음).
usage: docker run --rm --network host -v $W:/w -w /w lunch-pw:1 python3 tools/ver2b_wrap.py WxH script.py [원래 인자...]
- Browser.new_context 의 viewport 를 WxH 로 강제(W<900 이면 터치).
- /w/out/<x>/... 로 쓰는 스크린샷·파일·디렉터리를 /w/out/ver2b/<WxH>/<x>/... 로 바꾼다."""
import builtins
import os
import runpy
import sys

res, script = sys.argv[1], sys.argv[2]
W, H = (int(v) for v in res.split('x'))
TOUCH = W < 900
PRE = '/w/out/'
NEW = f'/w/out/ver2b/{res}/'


def fix(p):
    if isinstance(p, str) and p.startswith(PRE) and not p.startswith('/w/out/ver2b/'):
        return NEW + p[len(PRE):]
    return p


from playwright.sync_api import Browser, Page  # noqa: E402

_nc = Browser.new_context


def new_context(self, **kw):
    kw['viewport'] = {'width': W, 'height': H}
    kw['has_touch'] = TOUCH
    kw['is_mobile'] = TOUCH
    return _nc(self, **kw)


Browser.new_context = new_context
_ss = Page.screenshot


def screenshot(self, **kw):
    if 'path' in kw:
        kw['path'] = fix(kw['path'])
        os.makedirs(os.path.dirname(kw['path']), exist_ok=True)
    return _ss(self, **kw)


Page.screenshot = screenshot
_open = builtins.open


def open_(f, mode='r', *a, **k):
    if any(c in mode for c in 'wa'):
        f = fix(f)
        if isinstance(f, str):
            os.makedirs(os.path.dirname(f), exist_ok=True)
    return _open(f, mode, *a, **k)


builtins.open = open_
_mk = os.makedirs
os.makedirs = lambda p, *a, **k: _mk(fix(p), *a, **k)
sys.argv = [script] + sys.argv[3:]
sys.path.insert(0, '/w/tools')
runpy.run_path(f'/w/tools/{script}', run_name='__main__')
