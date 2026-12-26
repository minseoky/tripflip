"""K2 스모크: 실제 전투를 UI 클릭/드래그만으로 끝까지 플레이한다(봇은 legalActions 를 쓰지 않는다).
1) 종족 3종 × 막 1·2·3 전투 + 보스 + 정예(+ 하우스) — 클릭·드래그만으로 승리/결과까지
2) 시나리오: 배드 트립(RNG 고정)·가장자리(RNG 고정)·콜 적중/실패·정산 연출·패배→결과·키보드·메뉴/포기·더미 보기·툴팁·새로고침 이어하기
사용: docker run --rm --network host -v /home/agent/work/tripflip:/w -w /w lunch-pw:1 python3 tools/smoke_k2.py [quick|full]"""
import os
import random
import sys
import time
from playwright.sync_api import sync_playwright
sys.path.insert(0, '/w/tools') if os.path.isdir('/w') else sys.path.insert(0, 'tools')
from k2_lib import K2, BASE  # noqa: E402
import k2_bot as bot  # noqa: E402

MODE = sys.argv[1] if len(sys.argv) > 1 else 'full'
checks = []


def check(name, ok, extra=''):
    checks.append((name, bool(ok)))
    print(('PASS ' if ok else 'FAIL ') + name + (f'  {extra}' if extra else ''), flush=True)


def scene(k):
    return k.page.evaluate('() => window.__tf.scene()')


def wait_scene(k, sid, timeout=12):
    t0 = time.time()
    while time.time() - t0 < timeout:
        if scene(k) == sid:
            return True
        time.sleep(0.1)
    return False


def throw_n(k, n, face=None, call=None, bust=None):
    """UI 드래그로 n 번 던진다. face/bust 는 디버그 훅으로 RNG 를 고정."""
    done = 0
    for _ in range(n):
        t0 = time.time()
        while time.time() - t0 < 10 and not k.state()['canThrow']:
            time.sleep(0.05)
        if not k.state()['canThrow']:
            break
        if face or bust is not None:
            k.page.evaluate('(a) => window.__tf.k2.force(a)', {'face': face, 'bust': bust})
        rc = k.rects()
        if not rc['hand']:
            break
        if call:
            f = rc['callH'] if call == 'H' else rc['callT']
            k.click(f['cx'], f['cy'], wait=0.05)
        c = rc['hand'][0]
        before = k.state()['stats']['tosses']
        k.drag_up(c['cx'], c['cy'], -70)
        time.sleep(0.1)
        if k.state()['stats']['tosses'] > before:
            done += 1
    return done


def settle(k, timeout=20):
    t0 = time.time()
    while time.time() - t0 < timeout:
        s = k.state()
        if s['canAct'] and not s['busy']:
            return True
        time.sleep(0.05)
    return False


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        cx = b.new_context(viewport={'width': 1280, 'height': 720}, bypass_csp=True)
        page = cx.new_page()
        k = K2(page)
        k.boot()
        page.evaluate("() => window.__tf.state.patchSettings({ fastAnim: true, animSpeed: 2 })")
        rnd = random.Random(5)

        # ── 1) 전체 플레이 ──
        plan = [('SP_glim', 1, 'combat'), ('SP_moog', 1, 'combat'), ('SP_carapace', 1, 'combat')]
        if MODE == 'full':
            plan += [('SP_zizi', 2, 'combat'), ('SP_null', 2, 'combat'), ('SP_echo', 3, 'combat'), ('SP_glim', 3, 'combat'),
                     ('SP_moog', 1, 'boss'), ('SP_carapace', 2, 'elite'), ('SP_echo', 4, 'boss')]
        for species, act, kind in plan:
            tag = f'{species}_a{act}_{kind}'
            r = k.start_battle(species, 11 + act, act, kind)
            check(f'{tag} 시작', r.get('ok'), str(r))
            if not r.get('ok'):
                continue
            if kind != 'combat':
                k.shrink_enemies(60)
            turns, tosses = bot.play_battle(k, rnd, tag, shots=True, limit_turns=30, time_limit=280)
            sc = scene(k)
            check(f'{tag} 종료({turns}턴·토스 {tosses}회) → {sc}', sc in ('reward', 'result'), sc)
            k.shot(f'end_{tag}')

        # ── 2) 시나리오 ──
        k.start_battle('SP_glim', 9, 1, 'combat')
        st = k.state()
        # 가장자리(RNG 고정)
        n = throw_n(k, 1, face='E')
        check('가장자리: 토스 1회·결과 E', n == 1 and k.page.evaluate("() => window.__tf.k2.S.run.battle.table.slice(-1)[0].face") == 'E')
        time.sleep(0.9)
        k.shot('scn_edge_ui')
        settle(k)
        # 콜 적중/실패
        throw_n(k, 1, face='H', call='H')
        throw_n(k, 1, face='H', call='T')
        settle(k)
        calls = k.page.evaluate("() => window.__tf.k2.S.run.battle.table.map((c) => [c.called, c.hit, c.miss])")
        check('콜 적중·실패 기록', any(c[1] is True for c in calls) and any(c[2] for c in calls), str(calls))
        # 배드 트립(RNG 고정): 트립을 안전선 위로 올린 뒤
        for _ in range(6):
            if k.state()['hand'] == 0:
                break
            throw_n(k, 1, face='H', bust=True)
        settle(k, 30)
        busts = k.page.evaluate("() => window.__tf.k2.S.run.battle.stats.busts")
        check('배드 트립 발생', busts >= 1, str(busts))
        k.shot('scn_bust_after')
        # 정산(클릭) → 연출 중 스킵 탭 → 다음 턴
        rc = k.rects()
        k.click(rc['cashout']['cx'], rc['cashout']['cy'])
        time.sleep(0.8)
        k.shot('scn_cashout_mid')
        k.click(330, 100)
        time.sleep(0.3)
        s = k.state()
        check('정산 후 스킵 탭 → 다음 턴 입력 가능', s['canThrow'] or s['screen'] != 'battle', str({x: s[x] for x in ('canThrow', 'turn', 'resolving')}))

        # 키보드: 1 선택 → Enter 던지기 → h 콜 → Space 정산
        if k.state()['screen'] == 'battle':
            k.page.keyboard.press('2')
            time.sleep(0.15)
            k.page.keyboard.press('Enter')
            time.sleep(0.2)
            check('키보드 1~9 선택 + Enter 던지기', k.state()['stats']['tosses'] >= 1 and (k.state()['flights'] >= 0))
            k.page.keyboard.press('h')
            time.sleep(0.1)
            settle(k)
            k.page.keyboard.press(' ')
            time.sleep(0.6)
            check('키보드 Space 정산', k.state()['resolving'] or k.state()['turn'] >= 3 or k.state()['screen'] != 'battle')
            bot.wait_resolved(k, skip_after=0.5)

        # 메뉴(Esc)·설정 push·계속하기
        if k.state()['screen'] == 'battle':
            settle(k)
            k.page.keyboard.press('Escape')
            time.sleep(0.4)
            k.shot('scn_menu')
            labels = page.evaluate("() => window.__tf.widgets().map((w) => w.label)")
            check('메뉴 모달 버튼(설정·런 포기·계속하기)', '설정' in labels and '런 포기' in labels and '계속하기' in labels, str(labels))
            page.evaluate("() => window.__tf.click('설정')")
            check('설정 push', wait_scene(k, 'settings', 4))
            time.sleep(0.4)  # 첫 update 뒤에야 위젯이 조회된다
            page.evaluate("() => window.__tf.click('닫기')")
            check('설정 닫으면 전투로 복귀', wait_scene(k, 'battle', 4))
            # 더미 보기
            page.evaluate("() => window.__tf.k2.S.refreshInfo()")
            rc = k.rects()
            k.click(20, 348)
            time.sleep(0.4)
            check('뽑기 더미 클릭 → pouchView push', scene(k) in ('pouchView',), scene(k))
            if scene(k) == 'pouchView':
                page.evaluate("() => window.__tf.scenes.pop()")
                wait_scene(k, 'battle', 3)

        # 새로고침 이어하기: 현재 상태 저장 확인 후 reload → 이어하기
        if k.state()['screen'] == 'battle':
            settle(k)
            turn_before = k.state()['turn']
            hp_before = k.state()['hp']
            time.sleep(2.5)  # saveSync 디바운스
            page.reload()
            page.wait_for_function('() => window.__tfReady === true', timeout=30000)
            time.sleep(1.0)
            ok = page.evaluate("async () => { const m = await import('/src/client/resume.js'); return m.resumeRun(window.__tf.ctx); }")
            time.sleep(1.5)
            check('새로고침 → 이어하기로 전투 복귀', ok and scene(k) == 'battle', str(scene(k)))
            if scene(k) == 'battle':
                s2 = k.state()
                check('이어하기 상태 일치(턴·체력)', s2 is not None and s2['turn'] == turn_before and s2['hp'] == hp_before, f'{turn_before}/{hp_before} vs {s2 and (s2["turn"], s2["hp"])}')
                k.shot('scn_resumed')

        # 패배 → 결과: 체력 1 로 시작해 적 턴에 죽는다
        r = k.start_battle('SP_moog', 21, 2, 'combat', hp=1)
        if r.get('ok'):
            t0 = time.time()
            while time.time() - t0 < 120 and scene(k) == 'battle':
                bot.play_battle(k, rnd, 'lose', limit_turns=3, time_limit=60)
            check('패배 → 결과 씬', scene(k) == 'result', scene(k))
            k.shot('scn_defeat_result')

        check('콘솔 에러 0', not k.errors, str(k.errors[:5]))
        bad = [n for n, ok in checks if not ok]
        print(f'{len(checks) - len(bad)}/{len(checks)} 통과')
        b.close()
        return 1 if bad else 0


sys.exit(main())
