"""FX3 스모크: 그래픽·레이아웃 수정(보스 배치·팝업 불투명·도움말·설정 미리보기·맵 카드)을 3해상도로 캡처하고,
디버그 훅(__tf)이 ?debug=1 없이는 전혀 노출되지 않는지 확인한다.
usage: docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/smoke_fx3.py [BASE=http://localhost:8253]
결과: out/fx3/<해상도>_<장면>.png, 마지막 줄에 PASS/FAIL."""
import os
import sys
import time

for _a in sys.argv[1:]:
    if '=' in _a and not _a.startswith('http'):
        _k, _v = _a.split('=', 1)
        os.environ[_k] = _v
os.environ.setdefault('BASE', 'http://localhost:8253')
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import qa2_lib  # noqa: E402
from qa2_lib import Q, BASE  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

OUT = '/w/out/fx3' if os.path.isdir('/w') else os.path.abspath('out/fx3')
os.makedirs(OUT, exist_ok=True)
qa2_lib.OUT = OUT
qa2_lib.VPS['hd'] = (1366, 768, False)

fails = []


def check(name, ok, note=''):
    print(('PASS ' if ok else 'FAIL ') + name + (' ' + note if note else ''))
    if not ok:
        fails.append(name)


def no_debug_hooks(p):
    """?debug=1 가 없는 배포 URL: __tf·autoWin·giveGold·act 어느 것도 없어야 한다."""
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 1280, 'height': 720}, bypass_csp=True)
    page = ctx.new_page()
    page.goto(f'{BASE}/')
    page.wait_for_function('() => window.__tfReady === true', timeout=30000)
    time.sleep(1.0)
    r = page.evaluate("() => ({ tf: typeof window.__tf, keys: Object.keys(window).filter((k) => /^__tf/.test(k)) })")
    check('배포본에 window.__tf 없음', r['tf'] == 'undefined', str(r))
    check('__tf* 전역은 __tfReady 뿐', set(r['keys']) <= {'__tfReady'}, str(r['keys']))
    ctx.close()
    b.close()


def pass_for(p, tag):
    q = Q(p, tag)
    q.boot()
    q.quiet(tutorial_done=True)
    time.sleep(0.6)
    q.shot('hub')
    q.page.evaluate("() => window.__tf.state.patchSettings({ tutorialHints: false })")
    for act, nm in ((1, 'boss1'), (3, 'boss3'), (4, 'boss4')):
        r = q.inject('boss', act=act, wait=2.6)
        check(f'{tag} 보스 act{act} 진입', bool(r and r.get('ok')), str(r))
        q.shot(nm)
    q.inject('map', act=4, wait=1.0)
    q.shot('map4')
    q.inject('shop', wait=1.2)
    q.shot('shop')
    wid = q.page.evaluate("() => window.__tf.widgets().map((w) => w.label)")
    rm = next((w for w in wid if w.startswith('코인 제거')), None)
    check(f'{tag} 상점 서비스 버튼 존재', rm is not None, str(wid[:8]))
    if rm:
        q.click(rm)
        q.wait_scene('pouchView', 3)
        time.sleep(0.5)
        q.shot('pouch_overlay')
    q.go('settings')
    q.shot('settings')
    q.go('help')
    time.sleep(0.8)
    q.shot('help1')
    q.go('codex')
    q.shot('codex')
    check(f'{tag} 콘솔 오류 없음', not q.errors, str(q.errors[:3]))
    q.close()


with sync_playwright() as p:
    no_debug_hooks(p)
    for tag in ('pc', 'hd', 'land'):
        pass_for(p, tag)
print('FAIL: ' + ', '.join(fails) if fails else 'ALL PASS')
sys.exit(1 if fails else 0)
