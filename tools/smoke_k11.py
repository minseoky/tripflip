"""K11 스모크: 자원 변화의 원인 표시. 지지(지지: 공명 3↑ 모조 +1)·유물(트리플 왕관)·코인(모조 콩)으로 전투를 UI(마우스)로 진행하며
① 턴 시작 충전 라벨 ② 공명 ×4 모조 +1 라벨 ③ 종족/유물/코인 원인 라벨 ④ 모조 호버 툴팁(충전 요인·최근 변화 3줄) ⑤ 공명 라벨 호버 툴팁 ⑥ 공명 보상 한 줄 을 out/k11/*.png 로 캡처한다.
사용: docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/smoke_k11.py BASE=http://localhost:8243"""
import os
import sys
import time

for _a in sys.argv[1:]:
    if '=' in _a and not _a.startswith('http'):
        _k, _v = _a.split('=', 1)
        os.environ[_k] = _v
os.environ.setdefault('BASE', 'http://localhost:8243')
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import k6_lib  # noqa: E402
from k6_lib import K6  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

OUT = '/w/out/k11' if os.path.isdir('/w') else os.path.abspath('out/k11')
os.makedirs(OUT, exist_ok=True)
k6_lib.OUT = OUT
checks = []

INJECT = """
async ({species, seed, relics, pouch}) => {
  const tf = window.__tf; const ctx = tf.ctx;
  const rr = await import('/src/shared/run.js');
  let { run } = rr.createRun(ctx.content, { seed, speciesId: species, dose: 0 });
  if (relics) for (const r of relics) { const g = rr.gainRelic(ctx.content, run, r); run = g.run; }
  if (pouch) run = { ...run, pouch: { ...run.pouch, cards: pouch.map((id, i) => ({ inst: 'q' + (i + 1), id, up: { H: 0, T: 0 }, merged: false })) } };
  const n = run.map.nodes.find((x) => x.type === 'combat');
  run.map.start.push(n.id);
  const r = rr.dispatchRun(ctx.content, run, { type: 'selectNode', node: n.id });
  ctx.state.commitRun(r.run);
  tf.scenes.go('battle', { events: r.battleEvents });
  return { ok: true };
}
"""
RES = "() => window.__tf.k2.S.res"
IDLE = "() => { const s = window.__tf.k2.state(); return !s.busy && s.canAct && s.flights === 0 && !s.resolving; }"
BUBBLES = "() => window.__tf.k2.S.res.bubbles.map((b) => ({ res: b.res, text: b.text, t: b.t, kind: b.kind }))"


def check(name, ok, extra=''):
    checks.append((name, bool(ok)))
    print(('PASS ' if ok else 'FAIL ') + name + (f'  {extra}' if extra else ''), flush=True)


class K11(K6):
    def start(self, **kw):
        self.page.evaluate(INJECT, kw)
        time.sleep(0.3)

    def idle(self, timeout=25):
        try:
            self.page.wait_for_function(IDLE, timeout=timeout * 1000)
            return True
        except Exception:
            return False

    def bubbles(self):
        return self.page.evaluate(BUBBLES)

    def wait_bubble(self, sub, timeout=8, min_t=3):
        try:
            self.page.wait_for_function("([s, m]) => window.__tf.k2.S.res.bubbles.some((b) => b.text.includes(s) && b.t >= m)", arg=[sub, min_t], timeout=timeout * 1000)
            return True
        except Exception:
            return False

    def toss(self, face=None, call=None):
        """UI 로 한 번 던진다(드래그). face 를 주면 다음 토스 면을 고정."""
        if face:
            self.page.evaluate("(f) => window.__tf.k2.force({ face: f })", face)
        r = self.rects()
        c = r['hand'][0]
        if call:
            self.mclick(r['callH' if call == 'H' else 'callT']['cx'], r['callH' if call == 'H' else 'callT']['cy'])
        self.drag_up(c['cx'], c['cy'], dy=-90)

    def hover_at(self, x, y, wait=0.7):
        px, py = self.pt(x, y)
        self.page.mouse.move(px, py)
        time.sleep(0.05)
        self.page.mouse.move(px + 1, py + 1)
        time.sleep(wait)

    def mojo(self):
        return self.page.evaluate("() => window.__tf.k2.S.disp.player.mojo")


def boot(p, tag):
    q = K11(p, tag)
    q.boot()
    q.page.evaluate("() => window.__tf.state.patchSettings({ bgm: 0, sfx: 0, tutorialDone: true, tutorialHints: false })")
    return q


def part_zizi(p):
    q = boot(p, 'pc')
    q.page.add_init_script('window.__k2FreezeOnEnter = false')
    q.start(species='SP_zizi', seed=11)
    got = q.wait_bubble('턴 시작', timeout=8, min_t=6)
    check('① 전투 시작 턴 시작 충전 말풍선', got, str(q.bubbles()))
    q.shot('1_turn_start')
    q.idle()
    time.sleep(1.0)
    q.shot('1b_after_intro')
    # 모조 호버(툴팁: 충전 요인 + 최근 변화)
    q.hover_at(20, 310)
    q.shot('4_mojo_tip_start')
    q.hover_at(320, 200, wait=0.2)
    # H H H H — 지지 패시브(3연속) → 공명 ×4(모조 +1)
    seen = {}
    for i in range(4):
        q.toss(face='H')
        time.sleep(0.2)
        if i == 2:
            ok = q.wait_bubble('종족 패시브', timeout=9, min_t=4)
            seen['species'] = ok
            q.shot('3_species_label')
        if i == 3:
            ok = q.wait_bubble('공명', timeout=9, min_t=4)
            seen['res4'] = ok
            q.shot('2_resonance4_label')
            time.sleep(0.2)
            q.shot('2b_resonance4_note')
        q.idle()
        time.sleep(0.3)
    check('③ 지지: 공명 3 → "← 종족 패시브" 말풍선', seen.get('species'))
    check('② 공명 ×4 → "← 공명 ×4 보너스" 말풍선', seen.get('res4'))
    time.sleep(1.2)
    # 모조 호버: 최근 변화 3줄 + 요인 목록
    q.hover_at(20, 310)
    q.shot('4_mojo_tip_recent')
    tip = q.page.evaluate("() => window.__tf.k2.S.res.log.mojo.slice(-4).map((e) => e.delta + ':' + e.cause.kind)")
    check('④ 최근 변화 기록에 species·resonance·toss 원인', any('species' in t for t in tip) and any('resonance' in t for t in tip) and any('toss' in t for t in tip), str(tip))
    q.hover_at(320, 200, wait=0.2)
    # 공명 라벨 호버
    r = q.rects()
    last = r['table'][-1]
    q.hover_at(last['x'] + 36, last['y'] - 3)
    q.shot('5_resonance_label_tip')
    # 행운·트립·콜 호버
    q.hover_at(24, 44)
    q.shot('4b_luck_tip')
    q.hover_at(14, 120)
    q.shot('4c_trip_tip')
    q.hover_at(60, 284)
    q.shot('4d_calls_tip')
    check('페이지 오류 없음', not q.errors, str(q.errors[:3]))
    q.close()


def part_relic_coin(p):
    q = boot(p, 'pc')
    q.start(species='SP_glim', seed=5, relics=['REL_triple_crown'])
    q.idle()
    time.sleep(0.8)
    seen = False
    for i in range(4):
        q.toss(face='T')
        time.sleep(0.2)
        if i == 2:
            seen = q.wait_bubble('트리플 왕관', timeout=9, min_t=4)
            q.shot('3_relic_label')
        q.idle()
        time.sleep(0.3)
    check('③ 유물 트리플 왕관 → "← 유물 「트리플 왕관」" 말풍선', seen, str(q.bubbles()))
    q.hover_at(20, 310)
    q.shot('4_mojo_tip_relic')
    q.close()
    q = boot(p, 'pc')
    q.start(species='SP_glim', seed=5, pouch=['COM_mojo_bean'] * 8)
    q.idle()
    time.sleep(0.8)
    q.toss(face='H')
    time.sleep(0.2)
    ok = q.wait_bubble('모조 콩', timeout=9, min_t=3)
    q.shot('3_coin_label')
    check('③ 코인 즉시 효과 → "← 코인 「모조 콩」" 말풍선', ok, str(q.bubbles()))
    q.close()


def part_mobile(p):
    q = boot(p, 'land')  # 세로 화면은 「가로로 돌려 주세요」 오버레이가 입력을 막는다(의도) → 모바일 가로 844×390
    q.start(species='SP_zizi', seed=11)
    q.idle()
    time.sleep(0.8)
    for i in range(4):
        q.toss(face='H')
        time.sleep(0.2)
        if i == 3:
            ok = q.wait_bubble('공명', timeout=9, min_t=4)
            q.shot('m_resonance4')
            check('모바일: 공명 ×4 말풍선', ok, str(q.bubbles()) + str(q.page.evaluate("() => window.__tf.k2.state()")))
        q.idle()
        time.sleep(0.3)
    q.hover_at(20, 310)
    q.shot('m_mojo_tip')
    check('모바일 페이지 오류 없음', not q.errors, str(q.errors[:3]))
    q.close()


CARD = "() => window.__tf.explain.card()"


def part_explain(p):
    q = K11(p, 'pc')
    q.page.add_init_script('window.__tfTutorial = true')
    q.boot()
    q.page.evaluate("() => window.__tf.state.patchSettings({ bgm: 0, sfx: 0, tutorialDone: true, tutorialHints: true })")
    ids = q.page.evaluate("() => window.__tf.explain.glossary().map((e) => e.id)")
    q.page.evaluate("(m) => window.__tf.state.patchSettings({ tutorialSeen: m })", {i: True for i in ids if i not in ('mojoRefill', 'streak')})
    q.start(species='SP_zizi', seed=11)
    got = None
    for _ in range(60):
        c = q.page.evaluate(CARD)
        if c:
            got = c
            break
        time.sleep(0.2)
    check('⑤ mojoRefill 해설 카드(턴 시작 충전 원인)', got and got['id'] == 'mojoRefill' and '턴이 시작' in got['body'], str(got and got['body']))
    time.sleep(0.4)
    q.shot('6_card_mojoRefill')
    for _ in range(20):
        if not q.page.evaluate(CARD):
            break
        q.page.keyboard.press('Enter')
        time.sleep(0.2)
    q.idle()
    seen = None
    for i in range(4):
        q.toss(face='H')
        time.sleep(0.3)
        q.idle()
        for _ in range(40):
            c = q.page.evaluate(CARD)
            if c:
                seen = c
                break
            time.sleep(0.2)
        if seen:
            break
    check('⑤ streak 해설 카드: 이번 보상 내역 포함', seen and seen['id'] == 'streak' and '이번 보상은' in seen['body'], str(seen and seen['body']))
    time.sleep(0.4)
    q.shot('6_card_streak')
    check('해설 카드 페이지 오류 없음', not q.errors, str(q.errors[:3]))
    q.close()


with sync_playwright() as p:
    part_explain(p)
    part_zizi(p)
    part_relic_coin(p)
    part_mobile(p)
bad = [n for n, ok in checks if not ok]
print(f'\n{len(checks) - len(bad)}/{len(checks)} 통과', flush=True)
sys.exit(1 if bad else 0)
