"""K6 튜토리얼 스모크: 새 계정 → 허브 모달 → 튜토리얼 전투를 UI 입력만으로 끝까지(단계 캡처 out/k6/step_<n>.png, 단계 시트 steps_sheet.png),
건너뛰기 경로, 다시 보기, 도움말 슬라이드, 런 화면 코치마크(맵·보상·상점 1회 후 재방문 미표시), 안내 끄기, 세이브·통계 오염 없음, 콘솔 에러 0.
사용: docker run --rm --network host -v /home/agent/work/tripflip:/w -w /w lunch-pw:1 python3 tools/smoke_k6.py BASE=http://localhost:8237"""
import base64
import json
import os
import sys
import time

import k6_lib
from k6_lib import K6, OUT
from playwright.sync_api import sync_playwright

checks = []


def check(name, ok, extra=''):
    checks.append((name, bool(ok)))
    print(('PASS ' if ok else 'FAIL ') + name + (f'  {extra}' if extra else ''), flush=True)


SNAP_JS = """() => { const s = window.__tf.state.save; return {
  stats: s.stats, codex: s.codex, ach: s.achievements, rec: s.records, unlocks: s.unlocks, run: s.run, daily: s.daily,
  settings: s.settings, stateRun: window.__tf.state.run ? window.__tf.state.run.screen : null }; }"""


def register(q, nick):
    p = q.page
    p.click('role=tab[name="가입"]')
    time.sleep(0.3)
    p.fill('#f-nick', nick)
    p.fill('#f-pw', 'correct-horse-9')
    if not p.is_checked('#f-age'):
        p.click('#f-age')
    p.click('button[type=submit]')
    time.sleep(1.4)
    p.click('#f-ok')
    p.click('text=계속')
    return q.wait_scene('hub', 8)


def modal_labels(q):
    return q.page.evaluate("() => window.__tf.widgets().map(w => w.label)")


def sheet(q, files, out, cols=6, tw=320, th=180):
    """단계 캡처를 브라우저 캔버스로 한 장에 모은다(PIL 불필요)."""
    datas = []
    for f in files:
        with open(f, 'rb') as fh:
            datas.append('data:image/png;base64,' + base64.b64encode(fh.read()).decode())
    url = q.page.evaluate("""async ([datas, cols, tw, th]) => {
      const rows = Math.ceil(datas.length / cols);
      const c = document.createElement('canvas'); c.width = cols * tw; c.height = rows * th;
      const g = c.getContext('2d'); g.fillStyle = '#05030f'; g.fillRect(0, 0, c.width, c.height);
      await Promise.all(datas.map((d, i) => new Promise((res) => { const im = new Image(); im.onload = () => { g.drawImage(im, (i % cols) * tw, Math.floor(i / cols) * th, tw, th); res(); }; im.src = d; })));
      return c.toDataURL('image/png');
    }""", [datas, cols, tw, th])
    with open(out, 'wb') as fh:
        fh.write(base64.b64decode(url.split(',')[1]))


def main():
    vp = os.environ.get('VP', 'pc')
    nick = f'k6{int(time.time()) % 100000}'
    with sync_playwright() as p:
        q = K6(p, vp)
        page = q.page
        q.boot(guest=False, wait=1.2)
        q.click('시작하기')
        q.wait_scene('login')
        time.sleep(0.5)
        check('새 계정 가입 → 허브', register(q, nick))
        page.evaluate("() => window.__tf.state.patchSettings({ bgm: 0, sfx: 0 })")
        time.sleep(0.6)

        # ── 1. 첫 접속 모달 ──
        labels = modal_labels(q)
        check('허브 첫 접속: "튜토리얼부터 시작할까요?" 모달(네 / 건너뛰기)', '네' in labels and '건너뛰기' in labels, str(labels))
        check('모달 중 세이브에 tutorialDone 없음', page.evaluate('() => window.__tf.state.settings.tutorialDone') in (None, False))
        q.shot('k6_hub_modal')
        before = page.evaluate(SNAP_JS)

        # ── 2. 튜토리얼 전투 전체(UI 입력만) ──
        q.click('네')
        time.sleep(2.5)
        check('튜토리얼 전투 씬 진입', q.scene() == 'battle')
        check('튜토리얼은 진짜 런을 만들지 않음(세이브 run=null)', page.evaluate('() => window.__tf.state.save.run') is None)
        files = []

        def on_step(qq, d):
            n = len(files) + 1
            path = f'{OUT}/step_{n:02d}.png'
            qq.page.screenshot(path=path)
            files.append(path)
            # 입력 차단 검사: 첫 던지기 단계에서 정산 버튼·다른 코인을 눌러도 아무 일도 없어야 한다
            if d['id'] == 'throw1':
                r = qq.rects()
                qq.mclick(r['cashout']['cx'], r['cashout']['cy'])
                other = [c for c in r['hand'] if c['id'] != 'BAS_jab'][0]
                qq.drag_up(other['cx'], other['cy'])
                time.sleep(0.6)
                st = qq.tut()['state']
                check('action 단계: 구멍 밖(정산·다른 코인) 입력은 차단된다', st['table'] == 0 and st['turn'] == 1, str(st))
            if d['id'] == 'callpick':
                r = qq.rects()
                qq.mclick(r['callT']['cx'], r['callT']['cy'])
                time.sleep(0.3)
                check('콜 단계: 「뒤」 버튼(구멍 밖)은 눌리지 않는다', qq.page.evaluate('() => window.__tf.k2.S.callSel') in (None, 'H') and qq.tut()['id'] == 'callpick')

        seen = q.run_tutorial(shots=False, on_step=on_step)
        ids = [s[0] for s in seen]
        kinds = {s[1] for s in seen}
        check(f'튜토리얼 {len(seen)}단계 통과(info·action·watch 모두 사용)', len(seen) == 41 and kinds == {'info', 'action', 'watch'}, str(ids))
        for need in ['hp', 'intent', 'hand', 'table', 'mojo', 'luck', 'gauge', 'call', 'cashout', 'piles', 'throw1', 'instant', 'streak', 'callhit', 'cashout1', 'enemyturn', 'push', 'bust', 'edge', 'finish']:
            check(f'  단계 "{need}" 방문', need in ids)
        time.sleep(1.5)
        check('튜토리얼 승리 → 허브로 복귀', q.scene() == 'hub')
        st = page.evaluate(SNAP_JS)
        check('tutorialDone=true 저장', st['settings'].get('tutorialDone') is True)
        for k in ['stats', 'codex', 'ach', 'rec', 'unlocks', 'run', 'daily']:
            check(f'세이브 오염 없음: {k}', json.dumps(before[k], sort_keys=True) == json.dumps(st[k], sort_keys=True))
        check('원래 settings 값 보존(음량·효과 줄이기 등)', all(st['settings'].get(k) == before['settings'].get(k) for k in ['bgm', 'sfx', 'reduceFx', 'scale', 'colorAssist']))
        # 허브 미니 가이드(런 요소 개요)
        time.sleep(0.8)
        tour = page.evaluate('() => (window.__tf.hubTour ? window.__tf.hubTour() : null)')
        check('튜토리얼 직후 허브 미니 가이드(3단계)가 뜬다', tour and tour['total'] == 3, str(tour and tour.get('id')))
        q.shot('k6_hub_tour1')
        for _ in range(3):
            page.keyboard.press('Enter')
            time.sleep(0.4)
            if _ == 0:
                q.shot('k6_hub_tour2')
        check('미니 가이드 종료', page.evaluate('() => (window.__tf.hubTour ? window.__tf.hubTour() : null)') is None)
        if files:
            sheet(q, files, f'{OUT}/steps_sheet.png')
            check(f'단계 시트 저장({len(files)}장)', os.path.exists(f'{OUT}/steps_sheet.png'))

        # ── 3. 다시 보기 + 중간 건너뛰기 ──
        q.click('튜토리얼')
        time.sleep(2.5)
        check('허브 「튜토리얼」 버튼 → 튜토리얼 재시작', q.scene() == 'battle' and q.tut() is not None)
        tt = None
        for _ in range(60):
            tt = q.tut()
            if tt and tt['phase'] == 'show':
                break
            time.sleep(0.2)
        page.keyboard.press('Enter')
        time.sleep(0.3)
        page.keyboard.press('Enter')
        time.sleep(0.3)
        q.shot('k6_retry_step3')
        b = q.tut()['buttons']['skip']
        q.mclick(b['x'] + b['w'] // 2, b['y'] + b['h'] // 2)
        time.sleep(1.5)
        check('중간 「건너뛰기」 → 허브(진행 기록 영향 없음)', q.scene() == 'hub' and page.evaluate('() => window.__tf.state.save.run') is None)
        after2 = page.evaluate(SNAP_JS)
        check('건너뛰기 후에도 통계·도감 불변', json.dumps(before['stats']) == json.dumps(after2['stats']) and json.dumps(before['codex']) == json.dumps(after2['codex']))
        # 키보드 Esc 건너뛰기
        q.click('튜토리얼')
        time.sleep(2.2)
        for _ in range(40):
            tt = q.tut()
            if tt and tt['phase'] == 'show':
                break
            time.sleep(0.2)
        page.keyboard.press('Escape')
        time.sleep(1.2)
        check('Esc 로도 튜토리얼 건너뛰기', q.scene() == 'hub')

        # ── 4. 첫 접속 모달에서 「건너뛰기」 ──
        page.evaluate("() => window.__tf.state.patchSettings({ tutorialDone: false })")
        q.go('hub', wait=1.0)
        check('tutorialDone=false 면 모달이 다시 뜬다', '네' in modal_labels(q))
        q.click('건너뛰기')
        time.sleep(0.5)
        check('모달 「건너뛰기」 → tutorialDone=true·허브 유지', page.evaluate('() => window.__tf.state.settings.tutorialDone') is True and q.scene() == 'hub')
        q.go('hub', wait=0.8)
        check('완료 후 허브 재진입 시 모달 없음', '네' not in modal_labels(q))

        # ── 5. 도움말 슬라이드 ──
        q.click('도움말')
        time.sleep(0.6)
        q.shot('k6_help_1')
        for i in range(5):
            q.click('다음 ▶')
            time.sleep(0.3)
            if i == 2:
                q.shot('k6_help_4')
        q.shot('k6_help_6')
        lbls = modal_labels(q)
        check('도움말: 이전/다음/닫기 버튼, 마지막 장에서 다음 비활성', '◀ 이전' in lbls and '닫기' in lbls and any(w['label'] == '다음 ▶' and w['disabled'] for w in page.evaluate('() => window.__tf.widgets()')))
        q.click('닫기')
        time.sleep(0.4)
        check('도움말 닫기 → 허브', q.scene() == 'hub')

        # ── 6. 런 화면 코치마크: 맵·보상·상점 각 1회, 재방문 시 미표시 ──
        page.evaluate("() => window.__tf.state.patchSettings({ tutorialSeen: {}, tutorialHints: true })")
        q.inject('map', wait=1.0)
        time.sleep(4.8)
        ids_map = q.run_coach(f'{vp}_k6_map')
        check('맵 첫 진입: 코치마크 4단계', len(ids_map) == 4, str(ids_map))
        check('맵 본 기록(tutorialSeen.map)', page.evaluate('() => window.__tf.state.settings.tutorialSeen.map') is True)
        q.go('runMap', {'noIntro': True}, wait=1.2)
        check('맵 재방문: 코치마크 없음', q.coach() is None)
        q.inject('shop', wait=1.6)
        ids_shop = q.run_coach(f'{vp}_k6_shop')
        check('상점 첫 진입: 코치마크 3단계', len(ids_shop) == 3, str(ids_shop))
        q.inject('shop', wait=1.6)
        check('상점 재방문: 코치마크 없음', q.coach() is None)
        q.inject('combat', wait=1.5)
        page.evaluate('() => window.__tf.autoWin()')
        time.sleep(2.0)
        ids_rw = q.run_coach(f'{vp}_k6_reward')
        check('보상 첫 진입: 코치마크 3단계', len(ids_rw) == 3, str(ids_rw))
        q.inject('combat', wait=1.5)
        page.evaluate('() => window.__tf.autoWin()')
        time.sleep(2.0)
        check('보상 재방문: 코치마크 없음', q.coach() is None)
        for kind in ['rest', 'event']:
            q.inject(kind, wait=1.6)
            check(f'{kind} 첫 진입 코치마크', len(q.run_coach(f'{vp}_k6_{kind}')) >= 2)
        q.push('pouchView', {'mode': 'view'}, wait=0.8)
        check('주머니 첫 진입 코치마크', len(q.run_coach(f'{vp}_k6_pouch')) == 2)
        card = page.evaluate('() => window.__tf.state.run.pouch.cards[2]')
        q.push('coinDetail', {'card': card}, wait=0.8)
        check('코인 상세 첫 진입 코치마크', len(q.run_coach(f'{vp}_k6_coindetail')) == 2)
        q.pop(); q.pop()
        q.push('codex', wait=1.0)
        check('도감 첫 진입 코치마크', len(q.run_coach(f'{vp}_k6_codex')) == 3)
        q.pop()
        seen_map = page.evaluate('() => window.__tf.state.settings.tutorialSeen')
        check('화면별 본 기록 8개', sorted(seen_map) == ['codex', 'coinDetail', 'event', 'map', 'pouch', 'rest', 'reward', 'shop'], str(seen_map))

        # ── 7. 「안내 끄기」·설정 토글 ──
        page.evaluate("() => window.__tf.state.patchSettings({ tutorialSeen: {}, tutorialHints: true })")
        q.inject('rest', wait=1.6)
        d = None
        for _ in range(30):
            d = q.coach()
            if d and d['phase'] == 'show':
                break
            time.sleep(0.2)
        b = d['buttons']['off']
        q.mclick(b['x'] + b['w'] // 2, b['y'] + b['h'] // 2)
        time.sleep(0.6)
        check('코치마크 「안내 끄기」 → tutorialHints=false', page.evaluate('() => window.__tf.state.settings.tutorialHints') is False and q.coach() is None)
        q.inject('shop', wait=1.6)
        check('안내 끈 뒤 새 화면에도 코치마크 없음', q.coach() is None)
        q.push('settings', {'returnTo': None}, wait=0.6)
        q.shot('k6_settings')
        q.click('안내 말풍선')
        time.sleep(0.4)
        check('설정 「안내 말풍선」 켜기 → 안내 다시(tutorialHints=true, 본 기록 초기화)', page.evaluate('() => window.__tf.state.settings.tutorialHints') is True and not page.evaluate('() => window.__tf.state.settings.tutorialSeen || {}') )
        q.click('닫기')

        check('콘솔 에러 0', not q.errors, str(q.errors[:3]))
        q.close()

    bad = [c for c in checks if not c[1]]
    print(f'\n{len(checks) - len(bad)}/{len(checks)} 통과')
    sys.exit(1 if bad else 0)


main()
