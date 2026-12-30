// C1 — 던지기 직전 막대 문구(oddsbar) · 서스펜스·결과 3감정·카메라(fx) · 비행(flight) · 원인 표시(cause).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { oddsBarModel, barString, barWidth, facePcts } from '../../src/client/battle/v2/oddsbar.js';
import {
  SUSPENSE, hasSuspense, suspenseExtra, stretchTimeline, pulseAlpha, classifyCashout, outcomeLine, zoomCurve, createCamera, OUTCOME, BIG_MULT,
} from '../../src/client/battle/v2/fx.js';
import { FlightV2, shimTossEvent } from '../../src/client/battle/v2/flight.js';
import { buildTossTimeline } from '../../src/client/tosscinema.js';
import { attributeCausesV2, causeLabel } from '../../src/client/battle/v2/cause.js';
import { battleRun, V2, contentV2, useMeasure } from '../helpers/c1_v2.js';

const MEASURE = (ch) => (/[가-힯]/.test(ch) ? 10 : 5);

describe('던지기 직전 막대', () => {
  useMeasure(MEASURE);
  const { content, battle } = battleRun();
  const jab = battle.hand.find((c) => c.id === 'BAS_jab');
  const od = V2.tossOdds(content, battle, { inst: jab.inst });
  const view = content.coinView(jab);

  test('facePcts: 앞·뒤·잭팟 정수 % 합 100', () => {
    for (const o of [{ H: 6860, T: 2940, J: 200 }, { H: 4900, T: 4900, J: 200 }, { H: 475, T: 9025, J: 500 }]) {
      const p = facePcts(o);
      assert.equal(p.H + p.T + p.J, 100);
    }
    assert.deepEqual(facePcts({ H: 6860, T: 2940, J: 200 }), { H: 69, T: 29, J: 2 });
  });

  test('문구: 앞 69% 피해 6 🔥→2 (5%) │ 뒤 29% 피해 3 🔥→1 (2%) │ 잭팟 2%', () => {
    const m = oddsBarModel(od, view);
    assert.equal(barString(m), '앞 69% 피해 6 🔥→2 (5%) │ 뒤 29% 피해 3 🔥→1 (2%) │ 잭팟 2%');
    assert.equal(m.total.text, `이번 토스 터짐 ${od.bustTotal}%`);
    assert.equal(m.total.pct, od.bustTotal);
    assert.equal(od.bustTotal, 4);
  });

  test('열기가 이미 높으면 면별 열기·터짐%가 달라지고 합계는 tossOdds.bustTotal 과 같다', () => {
    const b2 = { ...battle, player: { ...battle.player, heat: 6 } };
    const o2 = V2.tossOdds(content, b2, { inst: jab.inst });
    const m = oddsBarModel(o2, view);
    assert.equal(m.total.pct, o2.bustTotal);
    assert.ok(barString(m).includes(`🔥→${o2.faces.H.heatFinal} (${o2.faces.H.pBust}%)`));
    assert.ok(barString(m).includes(`🔥→${o2.faces.T.heatFinal} (${o2.faces.T.pBust}%)`));
    assert.ok(o2.bustTotal >= 25, '열기 6 에서 던지면 큰 위험');
  });

  test('안전한 면은 (안전), 잭팟 없는 코인은 잭팟 조각이 없다', () => {
    const shell = { inst: 'kx', id: 'BAS_shell', up: { H: 0, T: 0 }, merged: false, temp: false };
    const o = V2.tossOdds(content, { ...battle, hand: [...battle.hand, shell] }, { inst: shell.inst });
    const m = oddsBarModel(o, content.coinView(shell));
    assert.ok(barString(m).includes('(안전)'));
    assert.equal(m.total.pct, 0);
    const noJ = { ...o, faces: { ...o.faces, J: null } };
    assert.ok(!barString(oddsBarModel(noJ, content.coinView(shell))).includes('잭팟'));
  });

  test('compact 는 효과 구절을 빼서 더 좁다 · uncertain 이면 "약"', () => {
    const full = oddsBarModel(od, view);
    const compact = oddsBarModel(od, view, { compact: true });
    assert.ok(barWidth(compact) < barWidth(full));
    assert.ok(!barString(compact).includes('피해'));
    assert.equal(oddsBarModel({ ...od, uncertain: true }, view).total.text, `이번 토스 터짐 약 ${od.bustTotal}%`);
    assert.equal(oddsBarModel(null, view), null);
  });

  test('막대 폭은 던지기 직전 영역(420px)에 들어온다 — 모든 코인·열기 0/6', () => {
    for (const heat of [0, 6]) {
      for (const c of battle.hand) {
        const b2 = { ...battle, player: { ...battle.player, heat } };
        const o = V2.tossOdds(content, b2, { inst: c.inst });
        if (!o) continue;
        const v = content.coinView(c);
        const m = oddsBarModel(o, v);
        const w = barWidth(m) <= 420 ? barWidth(m) : barWidth(oddsBarModel(o, v, { compact: true }));
        assert.ok(w <= 420, `${c.id} heat ${heat}: ${w}`);
      }
    }
  });
});

describe('서스펜스', () => {
  test('터질 확률 ≥ 25% 에서만(경계 24/25)', () => {
    assert.equal(hasSuspense(24), false);
    assert.equal(hasSuspense(25), true);
    assert.equal(hasSuspense(0), false);
    assert.equal(hasSuspense(null), false);
    assert.equal(suspenseExtra(25), SUSPENSE.slowTicks * (SUSPENSE.factor - 1));
    assert.equal(suspenseExtra(10), 0);
  });

  test('슬로우 길이 0.8~1.2초(48~72틱), 20틱 구간을 늘린다', () => {
    const slow = SUSPENSE.slowTicks * SUSPENSE.factor;
    assert.ok(slow >= 48 && slow <= 72, `${slow}틱`);
    assert.equal(SUSPENSE.slowTicks, 20);
  });

  const ev = { inst: 'k1', face: 'H', heatAfter: 7, streakAt: 1, tableIndex: 0 };
  const base = buildTossTimeline(shimTossEvent(ev), { from: { x: 100, y: 300 }, to: { x: 200, y: 170 }, speed: 1, reduceFx: false });

  test('stretchTimeline: 착지가 +40틱, 착지 전 구간만 늘고 이후 프레임은 같다', () => {
    const from = base.land - SUSPENSE.slowTicks;
    const tl = stretchTimeline(base, { from });
    assert.equal(tl.land, base.land + 40);
    assert.equal(tl.length, base.length + 40);
    assert.equal(tl.frames.length, tl.length);
    for (let t = 0; t < from; t++) assert.equal(tl.frames[t], base.frames[t]);
    for (let t = 0; t < 40 + SUSPENSE.slowTicks; t++) assert.equal(tl.frames[from + t], base.frames[from + Math.floor(t / SUSPENSE.factor)]);
    for (let t = base.land; t < base.length; t++) assert.equal(tl.frames[t + 40], base.frames[t]);
    assert.equal(tl.frames[tl.land].frame, base.frames[base.land].frame);
  });

  test('stretchTimeline: 큐는 시각 순서를 지키고 착지 큐가 착지 틱에 있다', () => {
    const from = base.land - SUSPENSE.slowTicks;
    const tl = stretchTimeline(base, { from });
    for (let i = 1; i < tl.cues.length; i++) assert.ok(tl.cues[i].tick >= tl.cues[i - 1].tick);
    const landCue = tl.cues.find((c) => c.id === 'sfx_coin_land');
    assert.equal(landCue.tick, tl.land);
    const trail = tl.cues.find((c) => c.id === 'fx_coin_trail');
    assert.equal(trail.until, tl.land);
    assert.equal(base.cues.find((c) => c.id === 'sfx_coin_land').tick, base.land);
  });

  test('FlightV2: 서스펜스 비행은 land +40 · 심장박동·가장자리 맥동 큐, 평범한 토스는 v1 과 같다', () => {
    const o = { ev, coin: { inst: 'k1', id: 'BAS_jab' }, view: {}, from: { x: 100, y: 300 }, to: { x: 200, y: 170 }, speed: 1, reduceFx: false, flick: 0 };
    const calm = new FlightV2({ ...o, bust: { pBust: 10, bust: false } });
    const tense = new FlightV2({ ...o, bust: { pBust: 25, bust: false } });
    const none = new FlightV2({ ...o, bust: null });
    assert.equal(calm.land, base.land);
    assert.equal(none.land, base.land);
    assert.equal(tense.land, base.land + 40);
    assert.equal(tense.suspense, true);
    assert.ok(tense.tl.cues.some((c) => c.id === 'sfx_heartbeat'));
    assert.ok(tense.tl.cues.some((c) => c.kind === 'ui' && c.id === 'edgePulse'));
    assert.ok(!calm.tl.cues.some((c) => c.id === 'sfx_heartbeat'));
    assert.equal(calm.ev.face, 'H');
  });

  test('잭팟(J)은 세운 코인 프레임·EDGE 연출을 쓰고, 판정(안전!) 큐는 타임라인에 없다(디렉터가 한다)', () => {
    const tl = buildTossTimeline(shimTossEvent({ ...ev, face: 'J' }), { from: { x: 100, y: 300 }, to: { x: 200, y: 170 } });
    assert.ok(tl.cues.some((c) => c.id === 'edge'));
    assert.ok(!tl.cues.some((c) => c.id === 'safe' || c.id === 'bustRoll'));
    assert.ok(!base.cues.some((c) => c.id === 'safe'));
  });

  test('가장자리 맥동: 초당 3회 이하·효과 줄이기는 0', () => {
    for (const rf of [false, true]) {
      let peaks = 0;
      let prev = 0;
      let prev2 = 0;
      for (let t = 0; t < 120; t++) {
        const a = pulseAlpha(t, { reduceFx: rf });
        if (prev > 0.3 && prev >= prev2 && prev >= a && prev > 0.5) peaks++;
        prev2 = prev; prev = a;
        if (rf) assert.equal(a, 0);
        assert.ok(a >= 0 && a <= 1);
      }
      assert.ok(peaks / 2 <= 3, `초당 ${peaks / 2}회`);
    }
  });
});

describe('결과 3감정', () => {
  const start = (mult) => ({ t: 'cashoutStart', heat: 5, mult, coins: 2 });
  test('대박(FX25 조건 정본): 배수 ≥ ×2.2 · 엘리트/보스 처치 · 2마리 이상 처치 · 잭팟 면. 일반 1마리 처치는 아니다', () => {
    assert.equal(BIG_MULT, 220);
    assert.equal(classifyCashout([start(219), { t: 'payout', face: 'H' }]), 'normal');
    assert.equal(classifyCashout([start(BIG_MULT), { t: 'payout', face: 'H' }]), 'big');
    assert.equal(classifyCashout([start(120), { t: 'payout', face: 'J' }]), 'big');
    assert.equal(classifyCashout([start(120), { t: 'payout', face: 'H' }, { t: 'death', target: 'e0' }]), 'normal');
    assert.equal(classifyCashout([start(120), { t: 'death', target: 'e0' }], () => 'elite'), 'big');
    assert.equal(classifyCashout([start(120), { t: 'death', target: 'e0' }, { t: 'death', target: 'e1' }]), 'big');
    assert.equal(classifyCashout([start(120), { t: 'death', target: 'player' }]), 'normal');
    assert.equal(classifyCashout([]), 'normal');
  });
  test('스타일: 대박·쪽박은 줌 1.1×·흔들림·전용 SFX, 보통은 흔들림 없음', () => {
    assert.equal(OUTCOME.big.zoom, 1.1);
    assert.equal(OUTCOME.bust.zoom, 1.1);
    assert.equal(OUTCOME.normal.zoom, 1);
    assert.equal(OUTCOME.normal.shake, null);
    assert.ok(OUTCOME.big.shake && OUTCOME.bust.shake);
    assert.equal(OUTCOME.big.sfx, 'sfx_cashout_big');
    assert.equal(OUTCOME.bust.sfx, 'sfx_bust');
    assert.equal(OUTCOME.big.banner, '대박!');
    assert.equal(OUTCOME.bust.banner, '터짐!');
    assert.notEqual(OUTCOME.big.color, OUTCOME.normal.color);
  });
  test('outcomeLine: ×배수 · 피해 · 방어', () => {
    const ev = [start(220), { t: 'damage', source: 'player', kind: 'attack', hpLoss: 10, blocked: 3 }, { t: 'block', target: 'player', delta: 6 }, { t: 'damage', source: 'player', kind: 'bust', hpLoss: 2, blocked: 0 }];
    assert.equal(outcomeLine(ev), '×2.2 · 피해 13 · 방어 6');
    assert.equal(outcomeLine([]), '');
  });
  test('zoomCurve: 1 → 1.1 → 1, 끝에서 정확히 1', () => {
    assert.equal(zoomCurve(0), 1);
    assert.ok(Math.abs(zoomCurve(10) - 1.1) < 1e-9);
    assert.equal(zoomCurve(40), 1);
    assert.equal(zoomCurve(-1), 1);
    for (let t = 0; t < 40; t++) assert.ok(zoomCurve(t) >= 1 && zoomCurve(t) <= 1.1);
  });
  test('카메라: reduceFx 면 줌을 아예 걸지 않는다', () => {
    const calls = [];
    const g = { save: () => calls.push('save'), translate() {}, scale() {} };
    const cam = createCamera({ reduceFx: () => true });
    cam.kick();
    assert.equal(cam.active, false);
    assert.equal(cam.begin(g), false);
    const cam2 = createCamera({ reduceFx: () => false });
    cam2.kick({ total: 20 });
    for (let i = 0; i < 8; i++) cam2.update();
    assert.equal(cam2.begin(g), true);
    for (let i = 0; i < 20; i++) cam2.update();
    assert.equal(cam2.active, false);
  });
});

describe('원인 표시(cause)', () => {
  const content = contentV2();
  test('던진 면·잔열·불씨·유물·코인 효과 문구', () => {
    const idx = new Map([['k1', { id: 'BAS_jab' }]]);
    const evs = [
      { t: 'turnStart', side: 'player', turn: 2 },
      { t: 'status', target: 'player', status: 'ember', value: 1, delta: 1 },
      { t: 'heat', value: 3, delta: 3, cause: 'carry' },
      { t: 'toss', inst: 'k1', id: 'BAS_jab', heatAdded: 2 },
      { t: 'heat', value: 5, delta: 2, cause: 'face' },
      { t: 'heat', value: 6, delta: 1, cause: 'op' },
      { t: 'trigger', source: 'relic', id: 'REL_lucky_antenna', on: 'tossed' },
      { t: 'heat', value: 7, delta: 1, cause: 'op' },
    ];
    const m = attributeCausesV2(evs, content, { coinIdx: idx });
    const heats = evs.filter((e) => e.t === 'heat');
    assert.equal(m.get(heats[0]).label, '← 넘어온 열기 · 불씨');
    assert.equal(m.get(heats[1]).label, '← 코인 「네온 잽」 🔥2');
    assert.equal(m.get(heats[2]).label, '← 코인 「네온 잽」');
    assert.equal(m.get(heats[3]).kind, 'relic');
    assert.ok(m.get(heats[3]).label.startsWith('← 유물 「'));
    assert.equal(causeLabel({ kind: 'carry' }), '← 넘어온 열기');
    assert.equal(causeLabel({ kind: 'ember' }), '← 불씨');
  });
  test('실전 이벤트: 모든 열기 상승에 원인이 붙는다', () => {
    let total = 0;
    let withCause = 0;
    for (const seed of [5, 6, 7, 8]) { // START1: 시작 주머니가 작아져 한 시드만으로는 열기 상승이 적을 수 있다
    const { content: c, run: r0 } = battleRun({ seed });
    let run = r0;
    for (let k = 0; k < 30 && run.screen === 'battle'; k++) {
      const b = run.battle;
      const toss = V2.legalActions(c, b).filter((a) => a.type === 'toss');
      const a = toss.length && b.table.length < 5 && b.player.heat < 5 ? toss[0] : { type: 'cashout' };
      const r = V2.dispatchRun(c, run, { type: 'battle', action: a });
      const idx = new Map();
      for (const pile of [b.hand, b.drawPile, b.discardPile, b.table]) for (const x of pile) idx.set(x.inst, x);
      const m = attributeCausesV2(r.battleEvents, c, { coinIdx: idx });
      for (const e of r.battleEvents) if (e.t === 'heat' && e.cause !== 'bust') { total++; if (m.has(e)) withCause++; }
      run = r.run;
    }
    }
    assert.ok(total > 3);
    assert.equal(withCause, total);
  });
});

// RULE1: 턴이 바뀌며 열기가 줄면 원인 문구에 전→후 값(8 → 5)을 보인다.
describe('원인 표시(cause) · 열기 감소', () => {
  test('잔열로 줄어든 턴은 전→후 값을 보인다', () => {
    const evs = [{ t: 'turnStart', side: 'player', turn: 2 }, { t: 'heat', value: 5, delta: -3, cause: 'carry' }];
    const m = attributeCausesV2(evs, contentV2(), {});
    assert.equal(m.get(evs[1]).label, '← 넘어온 열기 8 → 5');
  });
});
