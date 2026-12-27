"""QA2 인증·견고성: 가입(14세 확인·복구 코드)→로그아웃→로그인→복구, 잘못된 입력·중복 닉네임·틀린 비밀번호의 한글 메시지,
오프라인/서버 오류 토스트(게임 계속), 로그인 만료, 세이브 변조·구버전·손상 JSON 로드 복구.
사용: sh tools/pw.sh auth_qa2.py"""
import json
import os
import sys
import time
from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(__file__))
from qa2_lib import Q, BASE  # noqa: E402

checks = []


def check(name, ok, extra=''):
    checks.append((name, bool(ok)))
    print(('PASS ' if ok else 'FAIL ') + name + (f'  {extra}' if extra else ''), flush=True)


def alert(page):
    return page.evaluate("() => { const a = document.querySelector('.alert'); return a ? a.textContent : ''; }")


def hangul(s):
    return any('가' <= c <= '힣' for c in s)


def fill_submit(page, nick, pw, age=None, tab=None):
    if tab:
        page.click(f'role=tab[name="{tab}"]')
        time.sleep(0.3)
    page.fill('#f-nick', nick)
    page.fill('#f-pw', pw)
    if age is not None:
        if page.is_checked('#f-age') != age:
            page.click('#f-age')
    page.click('button[type=submit]')
    time.sleep(1.2)


def main():
    nick = f'qa{int(time.time()) % 100000}'
    with sync_playwright() as p:
        q = Q(p, 'pc')
        page = q.page
        q.boot(guest=False, wait=1.2)
        q.quiet()
        q.click('시작하기')
        q.wait_scene('login')
        time.sleep(0.6)
        # 가입 입력 검증 메시지
        fill_submit(page, '', '', tab='가입')
        m = alert(page)
        check(f'빈 입력 → 한글 안내 "{m}"', hangul(m))
        fill_submit(page, nick, 'abcdefgh', age=False)
        m = alert(page)
        check(f'14세 미확인 → "{m}"', '14' in m)
        fill_submit(page, 'a', 'abcdefgh', age=True)
        m = alert(page)
        check(f'너무 짧은 닉네임 → "{m}"', hangul(m) and '닉네임' in m)
        fill_submit(page, nick, 'short', age=True)
        m = alert(page)
        check(f'짧은 비밀번호 → "{m}"', hangul(m) and '비밀번호' in m)
        fill_submit(page, '<b>x</b>', 'abcdefgh', age=True)
        m = alert(page)
        check(f'특수문자 닉네임 → "{m}"', hangul(m))
        # 가입 성공 → 복구 코드
        fill_submit(page, nick, 'correct-horse-9', age=True)
        code = page.evaluate("() => { const c = document.querySelector('code.recovery'); return c ? c.textContent : ''; }")
        check(f'가입 → 복구 코드 표시({code[:4]}…)', len(code) >= 8)
        check('복구 코드 확인 전엔 "계속" 비활성', page.is_disabled('text=계속'))
        page.click('#f-ok')
        page.click('text=계속')
        check('가입 후 허브 도착', q.wait_scene('hub', 8))
        check('계정 상태 표시(닉네임)', q.page.evaluate('() => window.__tf.state.user && window.__tf.state.user.nick') == nick)
        # 로그아웃 → 로그인
        q.push('account')
        q.click('로그아웃')
        time.sleep(0.6)
        q.click('로그아웃')  # 확인 모달
        time.sleep(1.2)
        check('로그아웃 → 타이틀/로그인', q.scene() in ('title', 'login'), q.scene())
        if q.scene() == 'title':
            q.click('시작하기')
            q.wait_scene('login')
        time.sleep(0.5)
        fill_submit(page, nick, 'wrong-password-1')
        m = alert(page)
        check(f'틀린 비밀번호 → "{m}"', '맞지 않' in m)
        fill_submit(page, nick, 'correct-horse-9')
        check('올바른 비밀번호로 로그인 → 허브', q.wait_scene('hub', 8))
        # 중복 가입
        page.evaluate("async () => { await window.__tf.ctx.api.logout(); window.__tf.state.user = null; window.__tf.state.guest = true; }")
        q.go('login', wait=0.8)
        fill_submit(page, nick, 'another-pass-77', age=True, tab='가입')
        m = alert(page)
        check(f'중복 닉네임 → "{m}"', '이미' in m)
        # 비밀번호 복구
        page.click('text=뒤로')
        time.sleep(0.4)
        q.go('login', wait=0.8)
        page.click('text=비밀번호를 잊었어요')
        time.sleep(0.4)
        inputs = page.query_selector_all('form input')
        vals = [nick, code, 'brand-new-pass-1']
        for el, v in zip(inputs, vals):
            el.fill(v)
        page.click('button[type=submit]')
        time.sleep(1.5)
        check('복구 코드로 비밀번호 재설정 → 새 코드 또는 허브', page.query_selector('code.recovery') is not None or q.scene() == 'hub')

        # 서버 오류·오프라인: 게스트 상태로 설정을 바꿔도 게임이 계속된다
        q.go('login', wait=0.5)
        try:
            page.click('text=게스트로 시작', timeout=3000)
        except Exception:
            pass
        q.wait_scene('hub', 6)
        page.route('**/api/**', lambda r: r.abort())
        page.evaluate("() => window.__tf.ctx.saveSync.setGuest(false)")
        page.evaluate("() => window.__tf.state.patchSettings({ reduceFx: true })")
        for _ in range(40):
            time.sleep(0.25)
            if page.evaluate("() => window.__tf.ctx.saveSync.status()") != 'pending':
                break
        toast = page.evaluate("() => window.__tf.ctx.saveSync.status()")
        check(f'서버 오프라인: 상태 offline(게임 계속) — {toast}', toast == 'offline')
        page.evaluate("() => window.__tf.state.patchSettings({ reduceFx: false })")
        check('오프라인에서도 화면 정상(허브)', q.scene() == 'hub')
        page.unroute('**/api/**')
        # 로그인 만료(401)
        page.route('**/api/save', lambda r: r.fulfill(status=401, content_type='application/json', body=json.dumps({'error': {'code': 'UNAUTHORIZED', 'message': '로그인이 필요해요.'}})))
        page.evaluate("() => window.__tf.state.patchSettings({ reduceFx: true })")
        for _ in range(40):
            time.sleep(0.25)
            if page.evaluate("() => window.__tf.ctx.saveSync.status()") != 'pending':
                break
        st = page.evaluate("() => window.__tf.ctx.saveSync.status()")
        check(f'로그인 만료(401) → 게스트 전환({st}), 게임 계속', st == 'guest' and q.scene() == 'hub')
        page.unroute('**/api/save')

        # 세이브 변조·구버전·손상
        base = page.evaluate("() => JSON.parse(localStorage.getItem('tripflip.save'))")

        def reload_with(raw, expect_note=None):
            page.evaluate("([k, v]) => { localStorage.setItem(k, v); }", ['tripflip.save', raw])
            page.evaluate("() => localStorage.removeItem('tripflip.account')")
            page.goto(f'{BASE}/?debug=1&rules=1')
            page.wait_for_function('() => window.__tfReady === true', timeout=30000)
            time.sleep(1.0)
            return page.evaluate("() => ({ scene: window.__tf.scene(), save: window.__tf.state.save, note: window.__tf.ctx.saveSync.loadNote() })")

        r = reload_with('{"version":1,')
        check('손상 JSON → 새 세이브로 시작(타이틀)', r['scene'] == 'title' and r['note'] == 'corrupt', str(r['note']))
        bak = page.evaluate("() => localStorage.getItem('tripflip.save.bak')")
        check('손상 원본은 .bak 에 보관', bak == '{"version":1,')
        tam = json.loads(json.dumps(base))
        tam['codex']['coins'] = ['BAS_jab', '<script>', 12]
        tam['stats']['runs'] = 'many'
        tam['settings']['bgm'] = 99
        tam['unlocks']['species'] = ['SP_glim', 'SP_moog', 'SP_carapace', 'SP_zizi', 'SP_echo']
        r = reload_with(json.dumps(tam))
        check('변조 세이브 → 복구(깨진 값만 제거·해금 유지)', r['note'] == 'repaired' and r['save']['codex']['coins'] == ['BAS_jab'] and r['save']['stats']['runs'] == 0 and 'SP_echo' in r['save']['unlocks']['species'], str(r['save']['codex']['coins']))
        old = {'updatedAt': 5, 'codex': {'coins': ['BAS_jab']}}
        r = reload_with(json.dumps(old))
        check('구버전(버전 없음) 세이브 → 이관', r['save']['version'] == 1 and r['save']['codex']['coins'] == ['BAS_jab'])
        future = json.loads(json.dumps(base))
        future['version'] = 99
        r = reload_with(json.dumps(future))
        check('미래 버전 세이브 → 크래시 없이 새 세이브', r['scene'] == 'title' and r['save']['version'] == 1)
        # 손상된 진행 중 런: 이어하기 시 폐기+토스트, 게임 계속
        bad_run = json.loads(json.dumps(base))
        bad_run['run'] = {'v': 1, 'seed': 's', 'speciesId': 'SP_glim', 'hp': 'NaN'}
        page.evaluate("(v) => localStorage.setItem('tripflip.save', v)", json.dumps(bad_run))
        page.goto(f'{BASE}/?debug=1&rules=1')
        page.wait_for_function('() => window.__tfReady === true', timeout=30000)
        time.sleep(1.0)
        q.click('시작하기')
        time.sleep(0.5)
        if q.scene() == 'login':
            page.click('text=게스트로 시작')
        q.wait_scene('hub', 6)
        ok = q.click('이어하기', 2)
        time.sleep(1.0)
        check('손상된 런 이어하기 → 폐기 후 허브 유지', q.scene() == 'hub' and page.evaluate('() => window.__tf.state.save.run') is None, q.scene())

        real_err = [e for e in q.errors if not e.startswith('Failed to load resource') and 'net::ERR' not in e]
        check('콘솔 에러 0(의도한 네트워크 차단 제외)', not real_err, str(real_err[:4]))
        q.close()
    bad = [n for n, ok in checks if not ok]
    print(f'{len(checks) - len(bad)}/{len(checks)} 통과')
    return 1 if bad else 0


sys.exit(main())
