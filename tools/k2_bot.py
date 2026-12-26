"""K2 UI 봇: 전투를 마우스 드래그·클릭만으로 플레이한다(legalActions 미사용). smoke_k2.py·dbg_k2.py 가 쓴다."""
import time


def resolve_pending(k):
    """선택 대기(플립/리토스 대상 등): 후보 코인을 클릭, 없으면 건너뛰기 버튼."""
    rc = k.rects()
    pend = rc['pending']
    if not pend:
        return
    for opt in pend['options']:
        for t in rc['table']:
            if t['inst'] == opt:
                k.click(t['cx'], t['cy'])
                return
        for h in rc['hand']:
            if h['inst'] == opt:
                k.click(h['cx'], h['cy'])
                return
    k.click(rc['pendingSkip']['cx'], rc['pendingSkip']['cy'])


def play_turn(k, rnd, max_tosses=4, use_call=0.35, stop_trip=5):
    """한 턴: 코인을 드래그로 던진다(최대 n장). 반환 = 던진 횟수."""
    n = 0
    t0 = time.time()
    while n < max_tosses and time.time() - t0 < 40:
        s = k.state()
        if s['screen'] != 'battle' or s['ending']:
            return n
        if s['pending']:
            resolve_pending(k)
            time.sleep(0.1)
            continue
        if not s['canThrow']:
            time.sleep(0.04)
            continue
        rc = k.rects()
        if not rc['hand'] or s['table'] >= 8:
            break
        if s['trip'] >= stop_trip and rnd.random() < 0.7:
            break
        c = rc['hand'][rnd.randrange(len(rc['hand']))]
        if rnd.random() < use_call and s['hand'] > 0:
            f = rc['callH'] if rnd.random() < 0.5 else rc['callT']
            k.click(f['cx'], f['cy'], wait=0.04)
        k.drag_up(c['cx'], c['cy'], -rnd.choice([40, 60, 90]))
        n += 1
        time.sleep(0.04)
    return n


def do_cashout(k, timeout=12):
    t0 = time.time()
    while time.time() - t0 < timeout:
        s = k.state()
        if s['screen'] != 'battle':
            return True
        if s['canAct'] and not s['pending']:
            break
        time.sleep(0.05)
    rc = k.rects()
    k.click(rc['cashout']['cx'], rc['cashout']['cy'])
    return True


def wait_resolved(k, timeout=45, skip_after=1.0):
    """정산·적 턴 연출이 끝나길 기다린다(skip_after 초 뒤에는 빈 곳을 탭해 건너뛴다)."""
    t0 = time.time()
    tapped = 0
    while time.time() - t0 < timeout:
        s = k.state()
        if s is None or s['screen'] != 'battle':
            return True
        if s['canThrow'] or s['pending']:
            return True
        if s['resolving'] and skip_after is not None and time.time() - t0 > skip_after and tapped < 3:
            k.click(330, 100)
            tapped += 1
            time.sleep(0.3)
        time.sleep(0.06)
    return False


def play_battle(k, rnd, tag='', limit_turns=14, shots=False, time_limit=200, skip_after=1.0):
    turns = 0
    tosses = 0
    t0 = time.time()
    while turns < limit_turns and time.time() - t0 < time_limit:
        s = k.state()
        if s is None or s['screen'] != 'battle':
            break
        if s['pending']:
            resolve_pending(k)
            time.sleep(0.2)
            continue
        if s['resolving']:
            wait_resolved(k, skip_after=skip_after)
            continue
        if not s['canThrow']:
            time.sleep(0.08)
            continue
        tosses += play_turn(k, rnd, max_tosses=rnd.choice([2, 3, 4, 5]))
        s = k.state()
        if s and s['screen'] == 'battle' and not s['pending']:
            if shots and turns == 0:
                time.sleep(0.9)
                k.shot(f'table_{tag}')
            do_cashout(k)
            turns += 1
            wait_resolved(k, skip_after=skip_after)
    # 승패가 난 뒤 연출(승리/패배 글자)이 끝나고 보상·결과 씬으로 넘어갈 때까지
    for _ in range(200):
        if k.page.evaluate('() => window.__tf.scene()') != 'battle':
            break
        time.sleep(0.1)
    return turns, tosses
