// [FX9] 배드 트립 확률 감사 — 미리보기(tossOdds 드라이런)가 실제 판정과 같은지, 냉정 자기 토스 규칙(RULES §3.3-7a),
// 판정 재굴림 없음(결정론·JSON 왕복), 기대 배드 트립 통계. 실제 data/*.json 콘텐츠를 쓴다(진정제·과다복용 등 실물 코인).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createBattle, dispatch, tossOdds, bustOutlook } from '../../src/shared/battle.js';
import { seedFor, bustSeedFor } from '../../src/client/tutorial/force.js';
import { loadContent } from '../../tools/bot/bust_stats.js';

const C = loadContent();
const pouch = (ids) => ids.map((id, i) => ({ inst: `k${i + 1}`, id, up: { H: 0, T: 0 }, merged: false }));

function start(ids, { trip = 0, mojo = null, statuses = {} } = {}) {
  const { state } = createBattle(C, { seed: 12345, kind: 'normal', speciesId: null, player: { hp: 70, maxHp: 70 }, pouch: pouch(ids), enemies: ['EN_slime_slot'], relics: [] });
  const s = structuredClone(state);
  s.player.trip = trip;
  if (mojo !== null) s.player.mojo = mojo;
  Object.assign(s.player.statuses, statuses);
  return s;
}

/** inst 코인을 face 로 착지시키고(bust: 판정 결과 고정) 던진다. */
function tossAs(s, inst, face, { bust = false, call = null } = {}) {
  const od = tossOdds(C, s, inst, { call });
  const x = structuredClone(s);
  x.rng.toss = seedFor(od.pH, od.pE, face);
  const p = od.bustByFace ? od.bustByFace[face] : od.bustPct;
  if (p > 0) x.rng.bust = bustSeedFor(p, bust);
  const a = { type: 'toss', inst };
  if (call) a.call = call;
  return { od, ...dispatch(C, x, a) };
}
const ev = (events, t) => events.filter((e) => e.t === t);

describe('FX9 냉정 자기 토스(RULES §3.3-7a)', () => {
  test('진정제 H 토스(trip 4, 안전선 4): 가산 +1 후 냉정으로 −1 → trip 4, 판정 없음, trip 이벤트 cause chill', () => {
    const s = start(Array(5).fill('UNC_chill_pill'), { trip: 4 });
    const inst = s.hand[0].inst;
    const { state, events } = tossAs(s, inst, 'H');
    assert.equal(state.player.trip, 4);
    assert.equal(state.player.statuses.chill, 2);
    assert.equal(ev(events, 'bustCheck').length, 0);
    const trips = ev(events, 'trip');
    assert.deepEqual(trips.map((e) => e.delta), [1, -1]);
    assert.equal(trips[1].cause, 'chill');
    assert.equal(state.rng.bust, s.rng.bust, 'rng.bust 미소비');
  });

  test('진정제 T 토스(trip 4): 가산 +1, 트립 −1(op), 냉정 소급 −1 → trip 3, 판정 없음', () => {
    const s = start(Array(5).fill('UNC_chill_pill'), { trip: 4 });
    const { state, events } = tossAs(s, s.hand[0].inst, 'T');
    assert.equal(state.player.trip, 3);
    assert.equal(ev(events, 'bustCheck').length, 0);
  });

  test('진정 포자 H(냉정 1)도 같은 규칙: trip 5 → 5(가산 0), 판정 없음', () => {
    const s = start(Array(5).fill('MOG_chill_spore'), { trip: 5 });
    const { state, events } = tossAs(s, s.hand[0].inst, 'H');
    assert.equal(state.player.trip, 5);
    assert.equal(ev(events, 'bustCheck').length, 0);
  });

  test('푸시 토스에서 냉정 획득: 가산 2 → 1 (판정은 남는다)', () => {
    // 모조 0·손이 전부 비용 1 이상이어야 푸시 — 진정제는 비용 0 이라 금고(비용 1, T 냉정 1)로 본다
    const vault = C.getCoin('UNC_bank_vault');
    assert.ok(vault.cost >= 1);
    const s = start(Array(5).fill('UNC_bank_vault'), { trip: 4, mojo: 0 });
    const { state, events } = tossAs(s, s.hand[0].inst, 'T', { bust: false });
    const t = ev(events, 'toss')[0];
    assert.equal(t.mode, 'push');
    assert.equal(t.tripGain, 2);
    assert.equal(state.player.trip, 5); // 4 + 2 − 1
    const chk = ev(events, 'bustCheck');
    assert.equal(chk.length, 1);
    assert.equal(chk[0].pBust, 20);
  });

  test('E21 유지: 이미 냉정 1 이면 가산 0, 소급 없음(trip 이벤트 cause 없음)', () => {
    const s = start(Array(5).fill('UNC_chill_pill'), { trip: 4, statuses: { chill: 1 } });
    const { state, events } = tossAs(s, s.hand[0].inst, 'H');
    assert.equal(state.player.trip, 4);
    assert.ok(ev(events, 'trip').every((e) => !e.cause));
  });

  test('콜이 빗나가면 즉시 효과(냉정)가 없으므로 가산 그대로 → 판정', () => {
    const s = start(Array(5).fill('UNC_chill_pill'), { trip: 4 });
    s.player.callsLeft = 1;
    const { state, events } = tossAs(s, s.hand[0].inst, 'T', { call: 'H', bust: false });
    assert.equal(ev(events, 'toss')[0].miss, true);
    assert.equal(state.player.trip, 5);
    assert.equal(ev(events, 'bustCheck')[0].pBust, 20);
  });
});

describe('FX9 미리보기 = 실제 판정', () => {
  test('과다복용(H: 트립 +2) trip 3: 예전 표시 0% → 면별 H 40%·T 0%, 최대 40%', () => {
    const s = start(Array(5).fill('RAR_overdose'), { trip: 3 });
    const inst = s.hand[0].inst;
    const od = tossOdds(C, s, inst);
    assert.equal(od.bustBase, 0);
    assert.equal(od.bustByFace.H, 40);
    assert.equal(od.bustByFace.T, 0);
    assert.equal(od.bustPct, 40);
    assert.equal(od.bustMin, 0);
    assert.equal(od.bustExact, false);
    assert.equal(od.bustDetail.H.trip, 6);
    assert.equal(od.bustDetail.H.safe, 4);
    const { events } = tossAs(s, inst, 'H', { bust: false });
    assert.equal(ev(events, 'bustCheck')[0].pBust, 40);
  });

  test('진정제 trip 4: 예전 표시 20% → 실제 0%(모든 면)', () => {
    const s = start(Array(5).fill('UNC_chill_pill'), { trip: 4 });
    const od = tossOdds(C, s, s.hand[0].inst);
    assert.equal(od.bustBase, 20);
    assert.equal(od.bustPct, 0);
    assert.equal(od.bustExact, true);
  });

  test('틸트: 안전선이 줄어든 값으로 판정·미리보기 동일', () => {
    const s = start(Array(5).fill('BAS_jab'), { trip: 3, statuses: { tilt: 1 } });
    const od = tossOdds(C, s, s.hand[0].inst);
    assert.equal(od.bustPct, 20);
    assert.equal(od.bustExact, true);
    const { events } = tossAs(s, s.hand[0].inst, 'H');
    assert.equal(ev(events, 'bustCheck')[0].pBust, 20);
  });

  test('미리보기는 상태·rng 를 바꾸지 않는다', () => {
    const s = start(Array(5).fill('RAR_overdose'), { trip: 3 });
    const before = JSON.stringify(s);
    tossOdds(C, s, s.hand[0].inst);
    bustOutlook(C, s);
    assert.equal(JSON.stringify(s), before);
  });

  test('bustOutlook: 코인 미선택 HUD = 던질 수 있는 손 코인 범위(푸시 반영)', () => {
    const s = start(['BAS_jab', 'BAS_jab', 'RAR_overdose', 'BAS_jab', 'BAS_jab'], { trip: 3 });
    const o = bustOutlook(C, s);
    assert.equal(o.min, 0);
    assert.equal(o.pct, 40);
    assert.equal(o.exact, false);
    // 모조 0 → 모두 푸시(+2): 예전 HUD(trip 1·모조 가정)는 0% 였지만 실제는 20%
    const p = start(Array(5).fill('BAS_jab'), { trip: 3, mojo: 0 });
    const q = bustOutlook(C, p);
    assert.equal(q.pct, 20);
    assert.equal(q.exact, true);
  });
});

describe('FX9 판정 재굴림 없음·통계', () => {
  test('같은 상태(JSON 왕복 포함)에서 같은 토스 → 같은 r·같은 결과(새로고침해도 다시 굴리지 않음)', () => {
    const s = start(Array(5).fill('BAS_jab'), { trip: 6 });
    const a = { type: 'toss', inst: s.hand[0].inst };
    const r1 = dispatch(C, s, a);
    const r2 = dispatch(C, JSON.parse(JSON.stringify(s)), a);
    assert.deepEqual(ev(r1.events, 'bustCheck'), ev(r2.events, 'bustCheck'));
    assert.equal(r1.state.rng.bust, r2.state.rng.bust);
  });

  test('bustChecks·bustOdds: 판정 1회마다 +1, +pBust', () => {
    const s = start(Array(5).fill('BAS_jab'), { trip: 5 });
    const { state } = tossAs(s, s.hand[0].inst, 'H', { bust: false });
    assert.equal(state.stats.bustChecks, 1);
    assert.equal(state.stats.bustOdds, 40);
  });
});
