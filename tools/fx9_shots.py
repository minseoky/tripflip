"""FX9 캡처: 진정제(UNC_chill_pill) H 토스 직전(미리보기·게이지 툴팁)·직후(냉정 원인 말풍선), 과다복용 선택(최대 n%),
배드 트립 배너("n% 확률에 걸렸어요"), 통계 화면 한 줄을 out/fx9/*.png 로 남긴다.
사용: docker run --rm --network host -v $PWD:/w -w /w lunch-pw:1 python3 tools/fx9_shots.py BASE=http://localhost:8259"""
import os
import sys
import time

for _a in sys.argv[1:]:
    if '=' in _a and not _a.startswith('http'):
        _k, _v = _a.split('=', 1)
        os.environ[_k] = _v
os.environ.setdefault('BASE', 'http://localhost:8259')
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import k6_lib  # noqa: E402
from k6_lib import K6  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

OUT = '/w/out/fx9' if os.path.isdir('/w') else os.path.abspath('out/fx9')
os.makedirs(OUT, exist_ok=True)
k6_lib.OUT = OUT
TAGS = os.environ.get('TAGS', 'pc,land').split(',')

# 주머니를 진정제 3·과다복용 1·잽 1 로 바꾼 런으로 첫 전투에 들어간다
INJECT = """
async ({seed}) => {
  const tf = window.__tf; const ctx = tf.ctx;
  const rr = await import('/src/shared/run.js');
  let { run } = rr.createRun(ctx.content, { seed, speciesId: 'SP_glim', dose: 0 });
  const ids = ['UNC_chill_pill', 'UNC_chill_pill', 'UNC_chill_pill', 'RAR_overdose', 'BAS_jab'];
  run = { ...run, pouch: { ...run.pouch, cards: run.pouch.cards.slice(0, 5).map((c, i) => ({ ...c, id: ids[i], up: { H: 0, T: 0 }, merged: false })) } };
  const n = run.map.nodes.find((x) => x.type === 'combat');
  run.map.start.push(n.id);
  const r = rr.dispatchRun(ctx.content, run, { type: 'selectNode', node: n.id });
  ctx.state.commitRun(r.run);
  tf.scenes.go('battle', { events: r.battleEvents });
  return r.run.battle.hand.map((c) => c.id);
}
"""
# 전투 상태의 트립을 바꾸고 표시를 다시 맞춘다(상태 객체 제자리 수정 = 디버그 훅 force 와 같은 방식)
SET_TRIP = """
({trip, chill}) => {
  const S = window.__tf.k2.S; const b = S.run.battle;
  b.player.trip = trip; b.player.statuses.chill = chill || 0; if (!chill) delete b.player.statuses.chill;
  b.player.mojo = Math.max(b.player.mojo, 3);
  window.__tf.state.run = S.run; S.real = b; S.reconcile(); S.refreshInfo(); S.gaugeShown = trip;
  return { trip: b.player.trip, hand: b.hand.map((c) => c.id) };
}
"""
SELECT = """
(id) => { const S = window.__tf.k2.S; const c = S.real.hand.find((x) => x.id === id); S.sel = c ? c.inst : null;
  const i = c ? S.handInfo(c.inst) : null; return i ? { inst: c.inst, bust: i.bust } : null; }
"""
THROW = """
({id, face, bust}) => { const tf = window.__tf; const S = tf.k2.S; const c = S.real.hand.find((x) => x.id === id);
  const f = tf.k2.force({ inst: c.inst, face, bust }); S.sel = null; const ok = tf.k2.throwCoin(c.inst); return { f, ok }; }
"""


def gauge_hover(q):
    # 게이지(논리 x 2..26, y 52..168) 위에 마우스
    px, py = q.pt(14, 120)
    q.page.mouse.move(px, py)
    time.sleep(0.9)


def away(q):
    px, py = q.pt(320, 60)
    q.page.mouse.move(px, py)


with sync_playwright() as p:
    for tag in TAGS:
        q = K6(p, tag)
        q.boot()
        q.page.evaluate("() => window.__tf.state.patchSettings({ bgm: 0, sfx: 0, tutorialDone: true, tutorialHints: false })")
        print(tag, q.page.evaluate(INJECT, {'seed': 7}), flush=True)
        time.sleep(3.0)
        q.page.evaluate("() => window.__tf.k2.skip()")
        time.sleep(0.5)
        print(q.page.evaluate(SET_TRIP, {'trip': 4}), flush=True)
        time.sleep(0.4)
        # 1) 진정제 선택: 예전 식이면 20%, 지금은 0%(안전)
        print('chill sel', q.page.evaluate(SELECT, 'UNC_chill_pill'), flush=True)
        time.sleep(0.3)
        q.shot('1_chill_selected')
        gauge_hover(q)
        q.shot('2_chill_gauge_tip')
        away(q)
        # 2) 과다복용 선택: 면마다 다름(H 트립 +2) → 최대 n%
        print('overdose sel', q.page.evaluate(SELECT, 'RAR_overdose'), flush=True)
        time.sleep(0.3)
        q.shot('3_overdose_selected')
        gauge_hover(q)
        q.shot('4_overdose_gauge_tip')
        away(q)
        # 3) 진정제 H 토스 → 직후: 트립 그대로, "냉정 덕분에 트립 +0"
        print('throw chill', q.page.evaluate(THROW, {'id': 'UNC_chill_pill', 'face': 'H', 'bust': None}), flush=True)
        for i, dt in enumerate((0.9, 0.6, 0.8)):
            time.sleep(dt)
            q.shot(f'5_chill_after_{i}')
        q.page.evaluate("() => window.__tf.k2.skip()")
        time.sleep(0.6)
        gauge_hover(q)
        q.shot('6_after_gauge_tip')
        away(q)
        # 4) 잽으로 배드 트립(20%) 강제 → 배너 아래 "20% 확률에 걸렸어요"
        print(q.page.evaluate(SET_TRIP, {'trip': 4, 'chill': 0}), flush=True)
        time.sleep(0.3)
        print('throw jab', q.page.evaluate(THROW, {'id': 'BAS_jab', 'face': 'H', 'bust': True}), flush=True)
        for i, dt in enumerate((1.0, 0.35, 0.35, 0.5)):
            time.sleep(dt)
            q.shot(f'7_bust_{i}')
        print('errors', q.errors[:3], flush=True)
        q.close()
    # 5) 통계 화면(진행 중 런 한 줄) — pc 만
    if 'pc' in TAGS:
        q = K6(p, 'pc')
        q.boot()
        q.page.evaluate("() => window.__tf.state.patchSettings({ bgm: 0, sfx: 0, tutorialDone: true, tutorialHints: false })")
        q.page.evaluate("""async () => { const tf = window.__tf; const ctx = tf.ctx; const rr = await import('/src/shared/run.js');
          let { run } = rr.createRun(ctx.content, { seed: 9, speciesId: 'SP_moog', dose: 0 });
          run = { ...run, stats: { ...run.stats, busts: 3, bustChecks: 14, bustOdds: 360 } };
          ctx.state.commitRun(run); tf.scenes.push('stats'); }""")
        time.sleep(1.8)
        q.shot('8_stats')
        print('errors', q.errors[:3], flush=True)
        q.close()
