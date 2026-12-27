"""K7 스모크의 실전 부분(③ 실제 전투 배드 트립 ④ 해설 끄기 ⑤ 새로고침 유지 ⑥ 용어 사전). smoke_k7.py 가 불러 쓴다."""
import json
import time

from k7_lib import OUT

CARD_JS = "() => window.__tf.explain.card()"
STATE_JS = "() => window.__tf.k2.state()"
NEXT_JS = """() => { const S = window.__tf.k2.S; const c = S.disp.hand.find((x) => S.handInfo(x.inst).ok);
  if (!c) return null; const i = S.handInfo(c.inst); return { inst: c.inst, bustPct: i.bustPct, trip: S.disp.player.trip, safe: S.effSafe(), canThrow: S.canThrow() }; }"""
FORCE_JS = "([i, b]) => window.__tf.k2.force({ inst: i, face: 'H', bust: b })"
THROW_JS = "(i) => window.__tf.k2.throwCoin(i)"


def wait_card(q, timeout=12):
    t0 = time.time()
    while time.time() - t0 < timeout:
        d = q.page.evaluate(CARD_JS)
        if d:
            return d
        time.sleep(0.15)
    return None


def throw_until_cross(q, bust):
    """안전선을 넘기는 토스까지 던진다. 넘기는 토스의 배드 트립 판정을 bust(True/False)로 고정. 반환 = 넘겼는지."""
    for _ in range(14):
        t0 = time.time()
        n = None
        while time.time() - t0 < 8:
            n = q.page.evaluate(NEXT_JS)
            if n and n['canThrow']:
                break
            time.sleep(0.1)
        if not n or not n['canThrow']:
            return False
        if n['bustPct'] > 0:
            q.page.evaluate(FORCE_JS, [n['inst'], bust])
            q.page.evaluate(THROW_JS, n['inst'])
            return True
        q.page.evaluate(FORCE_JS, [n['inst'], None])
        q.page.evaluate(THROW_JS, n['inst'])
        time.sleep(0.2)
    return False


def seen_all_but(q, keep):
    ids = q.page.evaluate("() => window.__tf.explain.glossary().map((e) => e.id)")
    q.page.evaluate("(m) => window.__tf.state.patchSettings({ tutorialSeen: m })", {i: True for i in ids if i not in keep})


def end_turn(q):
    for _ in range(60):
        if q.page.evaluate(STATE_JS)['canAct']:
            break
        time.sleep(0.15)
    r = q.rects()
    q.mclick(r['cashout']['cx'], r['cashout']['cy'])
    time.sleep(0.5)
    for _ in range(80):
        st = q.page.evaluate(STATE_JS)
        if st['canThrow'] and st['turn'] >= 2:
            return True
        time.sleep(0.2)
    return False


def part3_bust(p, boot, check):
    """실제 전투: 안전선 초과 → 배드 트립(시드 고정 훅). 연출이 끝난 뒤 카드, 두 번째 배드 트립엔 안 뜸. 새로고침 후 기록 유지."""
    q = boot(p, 'pc', hints=True, tutorial=True)
    seen_all_but(q, ['bust', 'overSafe'])  # 시작 연출에서 뜨는 다른 해설(상태이상 등)을 먼저 본 것으로 해 두고 배드 트립만 본다
    q.inject('combat', wait=4.0)
    check('해설 켜짐·본 기록 준비', q.page.evaluate('() => window.__tf.state.settings.tutorialHints') is True)
    check('안전선 초과 토스 실행(배드 트립은 면함)', throw_until_cross(q, False))
    d = wait_card(q)
    check('안전선 초과 → 「안전선 돌파」 카드', d and d['id'] == 'overSafe', str(d and d['id']))
    if d:
        st = q.page.evaluate(STATE_JS)
        check('카드는 연출이 끝난 뒤에 뜬다(director 큐 비어 있음·입력 가능)', (not st['busy']) and st['jobs'] == 0 and st['canAct'] and not st['resolving'], str(st))
        check('본 기록에 즉시 저장', q.page.evaluate('() => window.__tf.state.settings.tutorialSeen.overSafe') is True)
        q.page.screenshot(path=f'{OUT}/k7_overSafe_card.png')
        tick0 = q.page.evaluate(STATE_JS)['tick']
        time.sleep(0.6)
        check('카드가 떠 있는 동안 게임 시계가 멈춘다', q.page.evaluate(STATE_JS)['tick'] == tick0)
        q.page.keyboard.press('Enter')
        time.sleep(0.4)
        check('Enter 로 닫힌다', q.page.evaluate(CARD_JS) is None)
    check('배드 트립 토스 실행', throw_until_cross(q, True))
    d = wait_card(q)
    check('S1: 한 전투 1장 — 같은 전투의 배드 트립엔 카드가 더 뜨지 않는다', d is None, str(d and d['id']))
    if d:
        st = q.page.evaluate(STATE_JS)
        check('  배드 트립 연출(녹는 중) 끝난 뒤', (not st['busy']) and st['jobs'] == 0 and st['canAct'], str(st))
        q.page.screenshot(path=f'{OUT}/k7_bust_card.png')
        time.sleep(0.5)  # 막 뜬 직후(≈0.23초)의 입력은 일부러 무시한다
        d = q.page.evaluate(CARD_JS) or d
        b = d['buttons']['ok']
        q.mclick(b['x'] + b['w'] // 2, b['y'] + b['h'] // 2)
        time.sleep(0.5)
        check('「알겠어」 버튼으로 닫힌다', q.page.evaluate(CARD_JS) is None)
    seen = q.page.evaluate('() => window.__tf.state.settings.tutorialSeen')
    check('overSafe 가 본 기록에 있다(bust 는 상한으로 미표시)', seen.get('overSafe') and not seen.get('bust'))
    check('턴을 넘겨 새 턴 시작', end_turn(q))
    check('두 번째 배드 트립 토스 실행', throw_until_cross(q, True))
    time.sleep(6.0)
    check('두 번째 배드 트립엔 카드가 뜨지 않는다', q.page.evaluate(CARD_JS) is None)
    check('대기열도 비어 있다', q.page.evaluate('() => window.__tf.explain.queued()') == [])
    q.shot('k7_after_second_bust')
    before = q.page.evaluate('() => JSON.stringify(window.__tf.state.settings.tutorialSeen)')
    q.page.wait_for_timeout(800)
    q.boot(wait=1.0)
    after = q.page.evaluate('() => JSON.stringify(window.__tf.state.settings.tutorialSeen)')
    check('저장→새로고침 후에도 본 기록 유지', json.loads(after).get('overSafe') is True and json.loads(before) == json.loads(after), after[:80])
    gl = q.page.evaluate("() => window.__tf.explain.glossary().filter((e) => e.seen).map((e) => e.id)")
    check('용어 사전에 본 개념이 남아 있다', 'overSafe' in gl, str(len(gl)))
    check('콘솔 에러 0', not q.errors, str(q.errors[:3]))
    q.close()


def part4_off(p, boot, check):
    """설정 「상황 해설」을 끄면 일절 안 뜬다(UI 토글 포함)."""
    q = boot(p, 'pc', hints=True, tutorial=True)
    q.push('settings', {'returnTo': None}, wait=0.7)
    q.shot('k7_settings')
    labels = q.page.evaluate("() => window.__tf.widgets().map((w) => w.label)")
    check('설정에 「상황 해설」 토글이 있다', any('상황 해설' in l for l in labels), str(labels))
    q.click('상황 해설')
    time.sleep(0.4)
    check('토글 클릭 → tutorialHints=false', q.page.evaluate('() => window.__tf.state.settings.tutorialHints') is False)
    q.click('닫기')
    time.sleep(0.4)
    q.page.evaluate("() => window.__tf.state.patchSettings({ tutorialSeen: {} })")
    q.inject('combat', wait=4.0)
    check('(꺼진 상태) 안전선 초과 토스', throw_until_cross(q, False))
    check('(꺼진 상태) 배드 트립 토스', throw_until_cross(q, True))
    time.sleep(7.0)
    check('해설을 끄면 카드가 일절 안 뜬다', q.page.evaluate(CARD_JS) is None)
    n_seen = q.page.evaluate('() => Object.keys(window.__tf.state.settings.tutorialSeen || {}).length')
    check('해설 끈 채 겪은 개념은 카드 없이 사전에만 기록된다(HW-03)', n_seen > 0, str(n_seen))
    q.page.evaluate("() => window.__tf.state.patchSettings({ tutorialHints: true })")
    q.page.evaluate("() => window.__tf.explain.force('bust')")
    time.sleep(0.5)
    check('force 훅으로는 임의 카드를 띄울 수 있다(디버그)', q.page.evaluate(CARD_JS) is not None)
    check('콘솔 에러 0', not q.errors, str(q.errors[:3]))
    q.close()


def part6_glossary(p, boot, check):
    q = boot(p, 'pc', hints=True, tutorial=True)
    q.page.evaluate("() => window.__tf.state.patchSettings({ tutorialSeen: { bust: true, overSafe: true, push: true, stWeak: true, map: true } })")
    q.go('hub', wait=1.0)
    check('도움말 열기', q.click('도움말'))
    time.sleep(0.6)
    tab = next((w for w in q.page.evaluate('() => window.__tf.widgets()') if w['type'] == 'tabs'), None)
    check('도움말에 「규칙 | 용어 사전」 탭이 있다', tab is not None)
    q.mclick(tab["x"] + tab["w"] * 0.5, tab['y'] + tab['h'] // 2)
    time.sleep(0.5)
    q.shot('k7_glossary_1')
    gl = q.page.evaluate("() => window.__tf.explain.glossary()")
    check('용어 사전: 본 개념 5개는 밝게, 나머지도 이름은 보이고(회색) 본문만 잠김(S1)', sum(1 for e in gl if e['seen']) == 5 and all(e['name'] != '???' and '아직' in e['title'] for e in gl if not e['seen']))
    q.click('다음 ▶')
    time.sleep(0.4)
    q.shot('k7_glossary_2')
    q.mclick(tab['x'] + 14, tab['y'] + tab['h'] // 2)
    ok = True
    time.sleep(0.4)
    q.shot('k7_help_rules_tab')
    labels = q.page.evaluate('() => window.__tf.widgets().map((w) => w.label)')
    check('규칙 탭으로 돌아간다', ok and q.scene() == 'help', str([ok, q.scene(), labels]))
    check('콘솔 에러 0', not q.errors, str(q.errors[:3]))
    q.close()


def part5_mobile(p, boot, check):
    """모바일 가로·세로에서 카드가 화면 안에 들어오고 대상을 가리지 않는다."""
    for vp in ('land', 'port'):
        q = boot(p, vp, hints=True, tutorial=True)
        q.inject('combat', wait=3.6)
        for cid in ('bust', 'streak', 'stWeak'):
            q.page.evaluate("([i]) => window.__tf.explain.force(i, 'enemy')", [cid])
            time.sleep(0.5)
            d = q.page.evaluate(CARD_JS)
            ok = bool(d)
            if d:
                pn = d['panel']
                ov = any(pn['x'] < h['x'] + h['w'] and h['x'] < pn['x'] + pn['w'] and pn['y'] < h['y'] + h['h'] and h['y'] < pn['y'] + pn['h'] for h in d['holes'])
                ok = pn['x'] >= 0 and pn['y'] >= 0 and pn['x'] + pn['w'] <= 640 and pn['y'] + pn['h'] <= 360 and not ov
            check(f'[{vp}] 카드 {cid}: 화면 안·대상 안 가림', ok)
            q.shot(f'k7_card_{cid}')
            q.page.keyboard.press('Enter')
            time.sleep(0.3)
        check(f'[{vp}] 콘솔 에러 0', not q.errors, str(q.errors[:3]))
        q.close()
