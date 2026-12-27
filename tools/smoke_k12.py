"""K12 스모크: 해설 카드 타이밍. ① 한 전투에서 새 개념 4개 → 사건 직후 최대 3장, 다음 전투엔 이월 없음 ② 전투를 끝내는 정산의 개념이 보상 화면 전에 뜸
③ 사건 → 카드까지 프레임 수(≤40) ④ 캡처 out/k12/*.png.
사용: docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/smoke_k12.py BASE=http://localhost:8244"""
import os
import sys
import time

import k7_lib
from k7_lib import K7
from playwright.sync_api import sync_playwright

OUT = '/w/out/k12' if os.path.isdir('/w') else os.path.abspath('out/k12')
os.makedirs(OUT, exist_ok=True)
k7_lib.k6_lib.OUT = OUT  # q.shot 이 쓰는 저장 위치
checks = []
CARD = "() => window.__tf.explain.card()"
STATE = "() => window.__tf.k2.state()"

# 사건 → 개념: bust, push, flip, retoss (서로 다른 우선순위 4개)
# S1: 자동 해설은 4장(안전선·배드 트립·정산·적 의도)만, 전투당 1장
EVS = [{'t': 'bust'}, {'t': 'cashoutStart', 'mult': 10}]  # 적 의도 카드는 실제 전투 시작 사건이 이미 띄우므로 여기선 제외
IDS = ['bust', 'cashout']

# 사건을 넣고 카드가 뜰 때까지의 틱을 잰다(카드가 뜨면 S.tick 이 멈춘다)
WAIT_CARD_JS = """async () => {
  const k = window.__tf.k2; const t0 = k.S.tick;
  for (let i = 0; i < 400; i++) {
    const c = window.__tf.explain.card();
    if (c) return { id: c.id, frames: k.S.tick - t0 };
    await new Promise((r) => requestAnimationFrame(r));
  }
  return null;
}"""


def check(name, ok, extra=''):
    checks.append((name, bool(ok)))
    print(('PASS ' if ok else 'FAIL ') + name + (f'  {extra}' if extra else ''), flush=True)


def boot(p):
    q = K7(p, 'pc')
    q.page.add_init_script('window.__tfTutorial = true')
    q.boot(wait=1.0)
    q.page.evaluate("() => window.__tf.state.patchSettings({ bgm: 0, sfx: 0, tutorialDone: true, tutorialHints: true })")
    return q


def only_unseen(q, keep):
    ids = q.page.evaluate("() => window.__tf.explain.glossary().map((e) => e.id)")
    q.page.evaluate("(m) => window.__tf.state.patchSettings({ tutorialSeen: m })", {i: True for i in ids if i not in keep})


def dismiss(q):
    c0 = q.page.evaluate(CARD)
    if not c0:
        return True
    time.sleep(0.4)  # 막 뜬 직후의 입력은 무시된다
    q.page.keyboard.press('Enter')  # 한 번만: 연달아 누르면 뒤따라 뜬 다음 카드까지 닫아 버린다
    for _ in range(20):
        c = q.page.evaluate(CARD)
        if not c or c['id'] != c0['id']:
            return True
        time.sleep(0.1)
    return False


def part1(p):
    q = boot(p)
    only_unseen(q, IDS)
    q.inject('combat', wait=3.5)
    q.page.evaluate("(e) => window.__tf.ctx.explain.offerEvents(e, 0)", EVS)
    shown = []
    for n in range(4):
        r = q.page.evaluate(WAIT_CARD_JS)
        if not r:
            break
        shown.append(r)
        if n == 0:
            q.shot('k12_first_card')
            check('③ 사건 직후 카드까지 ≤40프레임', r['frames'] <= 40, str(r))
        time.sleep(0.4)
        if not dismiss(q):
            break
    check('① 새 개념 2개 → 1장만(전투당 상한)', len(shown) == 1, str(shown))
    check('① 우선순위 순(bust 먼저)', shown and shown[0]['id'] == 'bust', str([s['id'] for s in shown]))
    check('① 상한 넘는 건 버려 큐가 비어 있다', q.page.evaluate("() => window.__tf.explain.queued()") == [])
    dropped = [i for i in IDS if i not in [s['id'] for s in shown]]
    seen = q.page.evaluate("() => window.__tf.state.settings.tutorialSeen")
    check('① 버린 개념은 본 기록이 아니다', dropped and not seen.get(dropped[0]), str(dropped))
    # 다음 전투: 이월 금지
    q.page.evaluate('() => window.__tf.autoWin()')
    time.sleep(1.5)
    q.inject('combat', wait=4.0)
    time.sleep(2.0)
    check('① 다음 전투에서 이전 전투 개념이 뜨지 않는다', q.page.evaluate(CARD) is None and q.page.evaluate("() => window.__tf.explain.queued()") == [])
    q.shot('k12_next_battle')
    check('콘솔 에러 0', not q.errors, str(q.errors[:3]))
    q.close()


KILL_JS = """() => { const k = window.__tf.k2; const S = k.S;
  for (const e of S.real.enemies) { e.hp = 1; e.block = 0; }
  for (const e of S.run.battle.enemies) { e.hp = 1; e.block = 0; } return S.run.battle.enemies.map((e) => e.hp); }"""


def part2(p):
    q = boot(p)
    only_unseen(q, ['bust'])
    q.inject('combat', wait=3.5)
    # 적 HP 1 → 한 번 던지고 정산하면 전투가 끝난다. 정산 직전에 사건(푸시)을 올린다.
    def wait(key):
        t0 = time.time()
        while time.time() - t0 < 10 and not q.page.evaluate(STATE)[key]:
            time.sleep(0.1)

    def round_(offer):
        q.page.evaluate(KILL_JS)
        for _ in range(4 if offer else 1):  # 마지막 정산은 코인을 둘 던져 어떤 코인이든 피해가 들어가게
            wait('canThrow')
            inst = q.page.evaluate("() => { const h = window.__tf.k2.S.disp.hand; return (h.find((c) => /jab|dart/.test(c.id)) || h[0]).inst; }")
            q.page.evaluate("([i]) => window.__tf.k2.force({ inst: i, face: 'H' })", [inst])
            q.page.evaluate("(i) => window.__tf.k2.throwCoin(i)", inst)
            wait('canAct')
            time.sleep(0.3)
        r = q.rects()
        if r['enemies']:  # 살아 있는 적을 목표로 지정
            q.mclick(r['enemies'][0]['cx'], r['enemies'][0]['cy'])
        q.mclick(r['cashout']['cx'], r['cashout']['cy'])
        if offer:  # 정산 연출 중에 생긴 사건
            q.page.evaluate("(e) => window.__tf.ctx.explain.offerEvents(e, 0)", [{'t': 'bust'}])

    for _ in range(4):  # 적이 둘 이상이면 하나씩 잡고, 마지막 한 마리를 잡는 정산에서 사건을 올린다
        st0 = q.page.evaluate(STATE)
        alive = len([e for e in st0['enemies'] if e['alive']])
        print('round', st0['turn'], st0['enemies'], q.page.evaluate("() => window.__tf.k2.S.targetId"))
        round_(alive <= 1)
        if alive <= 1:
            break
        wait('canAct')
        time.sleep(0.5)
    got = None
    scene_at_card = None
    for _ in range(120):
        c = q.page.evaluate(CARD)
        if c:
            got = c
            scene_at_card = q.scene()
            break
        time.sleep(0.1)
    st = q.page.evaluate(STATE) if got else None
    print('state at card', st)
    check('② 전투 종료 정산의 개념 카드가 뜬다', got and got['id'] == 'bust', str(got and got['id']))
    check('② 카드가 뜬 때 아직 전투 씬(보상 화면 전)', scene_at_card == 'battle', str(scene_at_card))
    check('② 그 시점은 승리 연출이 끝난 뒤(ending)', st and st['ending'] and st['screen'] != 'battle', str(st and (st['ending'], st['screen'])))
    if got:
        q.shot('k12_ending_card')
        time.sleep(1.0)
        check('② 카드가 떠 있는 동안 자동 이동 없음', q.scene() == 'battle')
        dismiss(q)
        time.sleep(1.8)
        check('② 카드를 닫으면 보상 화면으로', q.scene() in ('reward', 'over', 'map'), q.scene())
        q.shot('k12_after_ending')
    check('콘솔 에러 0', not q.errors, str(q.errors[:3]))
    q.close()


def main():
    with sync_playwright() as p:
        part1(p)
        part2(p)
    bad = [c for c in checks if not c[1]]
    print(f'\n{len(checks) - len(bad)}/{len(checks)} 통과')
    sys.exit(1 if bad else 0)


main()
