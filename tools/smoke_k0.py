"""K0 스모크: 타이틀 → 게스트 → 허브 → 종족 선택 → 출발(맵) → 허브 복귀 → 이어하기, 콘솔 에러 0.
사용: STORE_DIR=out/qa_store_k0 PORT=8231 COOKIE_SECURE=false node src/server/server.js &
      docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/smoke_k0.py [BASE_URL]
BGM 파일(assets/audio/bgm/*.mp3)은 K4 산출물이라 404 는 허용한다."""
import os
import sys
import time
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else os.environ.get('BASE', 'http://localhost:8231')
OUT = '/w/out/k0' if os.path.isdir('/w') else os.path.abspath('out/k0')
os.makedirs(OUT, exist_ok=True)

errors = []
audio404 = [0]
external = []
checks = []


def check(name, ok, extra=''):
    checks.append((name, bool(ok)))
    print(('PASS ' if ok else 'FAIL ') + name + (f'  {extra}' if extra else ''))


def scene(page):
    return page.evaluate('() => window.__tf && window.__tf.scene()')


def wait_scene(page, sid, timeout=8):
    t0 = time.time()
    while time.time() - t0 < timeout:
        if scene(page) == sid:
            return True
        time.sleep(0.1)
    return False


def click(page, label, timeout=4):
    t0 = time.time()
    while time.time() - t0 < timeout:
        if page.evaluate('(l) => window.__tf.click(l)', label):
            time.sleep(0.3)
            return True
        time.sleep(0.1)
    return False


def run_flow(page, tag):
    page.goto(f'{BASE}/?debug=1&rules=1')
    page.wait_for_function('() => window.__tfReady === true', timeout=20000)
    time.sleep(0.8)
    check(f'{tag} 타이틀 진입', wait_scene(page, 'title'))
    titles = page.evaluate("() => window.__tf.widgets().filter(w => w.label === '시작하기').length")
    check(f'{tag} 타이틀 메뉴 버튼 1개(로고·메뉴 겹침 없음)', titles == 1)
    check(f'{tag} 시작하기 → 로그인', click(page, '시작하기') and wait_scene(page, 'login'))
    if page.is_visible('#rotate-skip'):  # 세로 폰 「가로로 돌려 주세요」 오버레이(의도)는 「세로로 계속하기」 로 닫는다
        page.click('#rotate-skip')
    page.click('text=게스트로 시작')
    check(f'{tag} 게스트 → 허브', wait_scene(page, 'hub'))
    time.sleep(0.5)
    check(f'{tag} 허브 새 런 → 종족 선택', click(page, '새 런') and wait_scene(page, 'speciesSelect'))
    time.sleep(0.6)
    page.screenshot(path=f'{OUT}/smoke_species_{tag}.png')
    check(f'{tag} 출발 → 맵', click(page, '출발') and wait_scene(page, 'runMap'))
    run = page.evaluate('() => { const r = window.__tf.state.run; return r && { screen: r.screen, sp: r.speciesId, hp: r.hp }; }')
    check(f'{tag} 런 생성(screen=map)', run and run['screen'] == 'map', str(run))
    saved = page.evaluate('() => { const r = window.__tf.state.save.run; return !!r && r.screen; }')
    check(f'{tag} 세이브에 런 저장', saved == 'map', str(saved))
    page.screenshot(path=f'{OUT}/smoke_runmap_{tag}.png')
    page.evaluate("() => window.__tf.scenes.go('hub')")  # 맵은 실제 씬(허브 버튼 없음) — 허브로 직접 이동해 이어하기를 확인
    check(f'{tag} 허브로 복귀', wait_scene(page, 'hub'))
    time.sleep(0.5)
    has_cont = page.evaluate("() => window.__tf.widgets().some(w => w.label === '이어하기')")
    check(f'{tag} 허브에 이어하기 표시', has_cont)
    check(f'{tag} 이어하기 → 맵', click(page, '이어하기') and wait_scene(page, 'runMap'))
    # 설정 push/pop
    page.evaluate("() => window.__tf.scenes.go('hub')")
    time.sleep(0.4)
    check(f'{tag} 설정 열기/닫기', click(page, '설정') and wait_scene(page, 'settings') and click(page, '닫기') and wait_scene(page, 'hub'))
    page.evaluate("() => window.__tf.scenes.push('credits')")
    time.sleep(0.3)
    check(f'{tag} 크레딧 열기/닫기', scene(page) == 'credits' and click(page, '닫기') and wait_scene(page, 'hub'))
    # 효과 줄이기 토글 후 화면이 죽지 않는다
    page.evaluate("() => window.__tf.state.patchSettings({ reduceFx: true })")
    time.sleep(0.5)
    page.evaluate("() => window.__tf.scenes.go('title')")
    time.sleep(0.5)
    check(f'{tag} 효과 줄이기 상태에서 타이틀', scene(page) == 'title' and page.evaluate('() => window.__tf.ctx.cycle.reduceFx === true'))
    page.evaluate("() => window.__tf.state.patchSettings({ reduceFx: false })")


with sync_playwright() as p:
    b = p.chromium.launch()
    for tag, vp, touch in (('pc', {'width': 1280, 'height': 720}, False), ('mobile', {'width': 390, 'height': 844}, True)):
        ctx = b.new_context(viewport=vp, bypass_csp=True, device_scale_factor=1, has_touch=touch, is_mobile=touch)
        page = ctx.new_page()
        page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        page.on('pageerror', lambda e: errors.append(f'pageerror: {e}'))
        page.on('response', lambda r: audio404.__setitem__(0, audio404[0] + 1) if (r.status == 404 and '/assets/audio/' in r.url) else (errors.append(f'HTTP {r.status} {r.url}') if r.status >= 400 else None))
        page.on('request', lambda r: external.append(r.url) if not r.url.startswith(BASE) and not r.url.startswith('data:') and not r.url.startswith('blob:') else None)
        run_flow(page, tag)
        ctx.close()
    b.close()

# BGM 404 는 브라우저가 "Failed to load resource" 콘솔 에러를 함께 남긴다 → 같은 개수만큼 제외
real = [e for e in errors if not e.startswith('Failed to load resource')]
extra_res = [e for e in errors if e.startswith('Failed to load resource')]
check('콘솔 에러 0', not real and len(extra_res) <= audio404[0], f'{real[:5]} (리소스 오류 {len(extra_res)} / 오디오 404 {audio404[0]})')
check('외부 요청 0', not external, str(external[:3]))
bad = [n for n, ok in checks if not ok]
print(f'{len(checks) - len(bad)}/{len(checks)} 통과')
sys.exit(1 if bad else 0)
