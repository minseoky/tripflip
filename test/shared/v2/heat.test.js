// Rules v2 — 열기: 가산·식히기 clamp 0..10, 잔열 3 감소(+불씨; RULE1 — v8 까지는 50%), 터짐 표 BUST_PCT·배수 표 MULT_PCT 전 구간,
// safeHeat, "열기 > 0 이면 열기가 오르지 않은 토스도 판정"(§4.4-7), 잭팟 무판정, noHeat.
// 근거: REDESIGN_V2 §4.1·§4.4(턴 시작 2, 토스 3·7)·부록 A·부록 B V1~V3·V10·V14·V15·V19. 계약: API_CONTRACT_V2 §2.1·§3·§7.5·§7.6.
import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';
import { eventsOf, firstEvent } from '../../helpers/index.js';
import { loadV2, v2Raw, startV2, tossAs, handInst, makePouchV2, stateFor, checkV2Invariants } from '../../helpers/v2.js';

const BUST = [0, 2, 5, 10, 15, 25, 35, 45, 60, 75, 90];
const MULT = [100, 110, 120, 140, 160, 180, 200, 220, 240, 270, 300];
const CARRY = [0, 0, 0, 0, 1, 2, 3, 4, 5, 6, 7]; // RULE1: max(0, heat-3) (v8: [0,0,1,1,2,2,3,3,4,4,5])

let V;
let C;
describe('Rules v2 · heat(열기·판정)', () => {
  before(async () => {
    V = await loadV2();
    C = V.createContent(v2Raw());
  });

  // 판정 r 을 정확한 값으로 고정해 던진다(V2 의 r=4/r=5 경계)
  function tossWithR(s, inst, f, r) {
    const x = structuredClone(s);
    x.rng.toss = stateFor(f === 'H' ? [99, 0] : [99, 99]);
    x.rng.bust = stateFor([r]);
    return V.dispatch(C, x, { type: 'toss', inst });
  }

  describe('부록 A 상수 표', () => {
    test('BUST_PCT · MULT_PCT · HEAT_MAX · HEAT_CARRY_PCT · BUST_HP_CAP', () => {
      assert.deepEqual([...V.V2_CONSTANTS.BUST_PCT], BUST);
      assert.deepEqual([...V.V2_CONSTANTS.MULT_PCT], MULT);
      assert.equal(V.V2_CONSTANTS.HEAT_MAX, 10);
      assert.equal(V.V2_CONSTANTS.HEAT_CARRY_PCT, 50, 'pct 모드용');
      assert.equal(V.V2_CONSTANTS.HEAT_DECAY_FLAT, 3);
      assert.equal(V.V2_CONSTANTS.BUST_HP_CAP, 10);
      assert.equal(V.V2_CONSTANTS.HAND_SIZE, 5);
      assert.equal(V.V2_CONSTANTS.TABLE_MAX, 10);
      assert.equal(V.V2_CONSTANTS.JACKPOT_BASE, 2);
      assert.equal(V.V2_CONSTANTS.BLESS_PCT, 10);
    });
    for (let h = 0; h <= 10; h++) {
      test(`열기 ${h}: 터짐 ${BUST[h]}% · 배수 ${MULT[h]} · 다음 턴 잔열 ${CARRY[h]}`, () => {
        assert.equal(V.bustChance(h, 0), BUST[h]);
        assert.equal(V.multPct(h), MULT[h]);
        assert.equal(V.multPct(h, 30), MULT[h] + 30);
        assert.equal(V.carryHeat(h, 0), CARRY[h]);
      });
    }
  });

  describe('§3 열기 순수 함수', () => {
    test('addHeat clamp 0..10', () => {
      assert.equal(V.addHeat(9, 3), 10);
      assert.equal(V.addHeat(1, -3), 0);
      assert.equal(V.addHeat(5, 0), 5);
    });
    test('carryHeat = clamp(max(0, heat-3) + ember, 0, 10) (V14, RULE1)', () => {
      assert.equal(V.carryHeat(7, 0), 4);
      assert.equal(V.carryHeat(7, 2), 6);
      assert.equal(V.carryHeat(0, 3), 3);
      assert.equal(V.carryHeat(9, 5), 10); // 6 + 5 → clamp
      assert.equal(V.carryHeat(10, 5), 10);
    });
    test('bustChance(heat, safeHeat): 열기 0 은 항상 0, 인덱스 clamp(D4)', () => {
      assert.equal(V.bustChance(5, 1), 15, 'V10');
      assert.equal(V.bustChance(1, 1), 0);
      assert.equal(V.bustChance(2, 1), 2);
      assert.equal(V.bustChance(10, 2), 60);
      assert.equal(V.bustChance(0, -1), 0, '열기 0 은 음수 safe 여도 0');
      assert.equal(V.bustChance(1, -1), 5);
      assert.equal(V.bustChance(10, -1), 90);
    });
    test('multPct 는 열기를 0..10 으로 자른다', () => {
      assert.equal(V.multPct(12), 300);
      assert.equal(V.multPct(-1), 100);
    });
  });

  describe('§4.4-3 열기 가산 · §4.4-7 판정(전투)', () => {
    test('V1: 열기 0, 🔥0 면 착지 → 열기 0, 판정 없음, heat 이벤트 없음', () => {
      const s = startV2(V, C, { pouch: makePouchV2(Array(5).fill('BAS_shell')) });
      const { state, events, before: x } = tossAs(V, C, s, handInst(s), 'H', { bust: true });
      assert.equal(state.player.heat, 0);
      assert.equal(eventsOf(events, 'bustCheck').length, 0);
      assert.equal(eventsOf(events, 'heat').length, 0);
      assert.equal(state.rng.bust, x.rng.bust);
    });

    test('V2: 열기 0, 🔥2 면 → 열기 2, 판정 5%: r=4 터짐 / r=5 안전', () => {
      const s = startV2(V, C);
      const a = tossWithR(s, handInst(s), 'H', 4);
      const ca = firstEvent(a.events, 'bustCheck');
      assert.deepEqual({ heat: ca.heat, pBust: ca.pBust, r: ca.r, bust: ca.bust }, { heat: 2, pBust: 5, r: 4, bust: true });
      const b = tossWithR(s, handInst(s), 'H', 5);
      const cb = firstEvent(b.events, 'bustCheck');
      assert.equal(cb.bust, false);
      assert.equal(b.state.player.heat, 2);
      const he = firstEvent(b.events, 'heat');
      assert.deepEqual({ value: he.value, delta: he.delta, cause: he.cause }, { value: 2, delta: 2, cause: 'face' });
    });

    test('V3: 열기 3, 🔥0 면(방어 코인) → 열기 3, 판정 10%', () => {
      const s = startV2(V, C, { pouch: makePouchV2(Array(5).fill('BAS_shell')) }, (x) => { x.player.heat = 3; });
      const { state, events } = tossAs(V, C, s, handInst(s), 'H');
      assert.equal(state.player.heat, 3);
      const c = firstEvent(events, 'bustCheck');
      assert.ok(c, '열기가 오르지 않은 토스도 판정한다');
      assert.equal(c.pBust, 10);
      assert.equal(c.heat, 3);
    });

    test('열기 9 + 🔥2 → 10 으로 잘리고 heatAdded 는 실제 오른 1', () => {
      const s = startV2(V, C, {}, (x) => { x.player.heat = 9; });
      const { state, events } = tossAs(V, C, s, handInst(s), 'H');
      assert.equal(state.player.heat, 10);
      assert.equal(firstEvent(events, 'toss').heatAdded, 1);
      assert.equal(state.table.at(-1).heatAdded, 1);
      assert.equal(firstEvent(events, 'bustCheck').pBust, 90);
    });

    test('식히기 clamp: 열기 1 에서 식히기 2 → 0, 최종 열기 0 이라 판정 없음', () => {
      const s = startV2(V, C, { pouch: makePouchV2(Array(5).fill('COM_calm')) }, (x) => { x.player.heat = 1; });
      const { state, events, before: x } = tossAs(V, C, s, handInst(s), 'T', { bust: true });
      assert.equal(state.player.heat, 0);
      assert.equal(eventsOf(events, 'bustCheck').length, 0);
      assert.equal(state.rng.bust, x.rng.bust);
      const he = eventsOf(events, 'heat').at(-1);
      assert.equal(he.cause, 'op');
      assert.equal(he.value, 0);
    });

    test('V10: safeHeat 1(무그) · 열기 5 → 판정 BUST_PCT[4] = 15%', () => {
      const s = startV2(V, C, { speciesId: 'SP_moog', pouch: makePouchV2(Array(5).fill('BAS_shell')) }, (x) => { x.player.heat = 5; });
      assert.equal(firstEvent(tossAs(V, C, s, handInst(s), 'H').events, 'bustCheck').pBust, 15);
    });

    test('safeHeat 유물(차가운 돌 +1): 열기 4 + 🔥2 → 6 → BUST_PCT[5] = 25%', () => {
      const s = startV2(V, C, { relics: ['REL_chill_stone'] }, (x) => { x.player.heat = 4; });
      const c = firstEvent(tossAs(V, C, s, handInst(s), 'H').events, 'bustCheck');
      assert.equal(c.pBust, 25);
      assert.equal(c.safeHeat, 1);
    });

    test('열기 ≤ safeHeat → p = 0 → bustCheck·난수 없음', () => {
      const s = startV2(V, C, { relics: ['REL_chill_stone'] });
      const { state, events, before: x } = tossAs(V, C, s, handInst(s), 'T', { bust: true });
      assert.equal(state.player.heat, 1);
      assert.equal(eventsOf(events, 'bustCheck').length, 0);
      assert.equal(state.rng.bust, x.rng.bust);
    });

    test('V6: 잭팟 토스는 열기 불변·판정 없음(열기 5 여도)', () => {
      const s = startV2(V, C, { pouch: makePouchV2(Array(5).fill('RAR_wild')) }, (x) => { x.player.heat = 5; });
      const { state, events } = tossAs(V, C, s, handInst(s), 'J', { bust: true });
      assert.equal(state.player.heat, 5);
      assert.equal(eventsOf(events, 'bustCheck').length, 0);
    });

    test('stats.bustChecks · bustOdds 누적', () => {
      let s = startV2(V, C);
      s = tossAs(V, C, s, handInst(s), 'H').state; // 0→2, 5%
      s = tossAs(V, C, s, handInst(s), 'H').state; // 2→4, 15%
      assert.equal(s.stats.bustChecks, 2);
      assert.equal(s.stats.bustOdds, 20);
    });
  });

  describe('§4.4 턴 시작 2 — 열기 3 감소 + 불씨, 턴 1 은 불씨만', () => {
    test('턴 1: heat = playerStatus.ember', () => {
      const s = startV2(V, C, { playerStatus: { ember: 2 } });
      assert.equal(s.turn, 1);
      assert.equal(s.player.heat, 2);
    });

    test('V14: 턴 종료 열기 7 → 다음 턴 시작 4 (heat 이벤트 cause carry)', () => {
      const s = startV2(V, C, {}, (x) => { x.player.heat = 7; });
      const res = V.dispatch(C, s, { type: 'cashout' });
      assert.equal(res.state.turn, 2);
      assert.equal(res.state.player.heat, 4);
      const carry = eventsOf(res.events, 'heat').find((e) => e.cause === 'carry');
      assert.ok(carry);
      assert.equal(carry.value, 4);
      assert.equal(carry.delta, -3);
    });

    test('V14: 적 턴에 불씨 2 를 받으면 다음 턴 시작 열기 = (7-3) + 2 = 6 (D19)', () => {
      const s = startV2(V, C, { enemies: ['EN_ember_imp'] }, (x) => { x.player.heat = 7; });
      const res = V.dispatch(C, s, { type: 'cashout' });
      assert.equal(res.state.player.heat, 6);
      assert.equal(res.state.player.statuses.ember, 2, '불씨는 턴 종료에만 줄어든다');
    });

    test('V15: 턴 시작 열기 3, 첫 토스 🔥0 → 판정 10% (잔열에도 걸린 것이 있다)', () => {
      const s = startV2(V, C, { pouch: makePouchV2(Array(5).fill('BAS_shell')) }, (x) => { x.player.heat = 6; });
      const next = V.dispatch(C, s, { type: 'cashout' }).state;
      assert.equal(next.player.heat, 3);
      const c = firstEvent(tossAs(V, C, next, handInst(next), 'T').events, 'bustCheck');
      assert.equal(c.pBust, 10);
    });

    test('§7.8-6 정산은 열기를 내리지 않는다 — 정산한 열기 4 가 다음 턴 1 로 (D16, RULE1)', () => {
      let s = startV2(V, C);
      s = tossAs(V, C, s, handInst(s), 'H').state;
      s = tossAs(V, C, s, handInst(s), 'H').state;
      assert.equal(s.player.heat, 4);
      const res = V.dispatch(C, s, { type: 'cashout' });
      assert.equal(firstEvent(res.events, 'cashoutEnd').heat, 4);
      assert.equal(res.state.player.heat, 1);
    });
  });

  describe('V19 noHeat(수도승 방석) — 열기가 절대 오르지 않는다(D18)', () => {
    test('🔥3 면 5회 → 열기 0, 판정 0회, 정산 배수 100', () => {
      let s = startV2(V, C, { relics: ['REL_monks_calm'], pouch: makePouchV2(Array(5).fill('COM_bomb')) });
      let checks = 0;
      for (let i = 0; i < 5; i++) {
        const r = tossAs(V, C, s, handInst(s), 'H', { bust: true });
        checks += eventsOf(r.events, 'bustCheck').length;
        assert.equal(r.state.table.at(-1).heatAdded, 0);
        s = r.state;
      }
      assert.equal(s.player.heat, 0);
      assert.equal(checks, 0);
      const res = V.dispatch(C, s, { type: 'cashout' });
      assert.equal(firstEvent(res.events, 'payout').mult, 100);
    });
    test('heat op 도 막힌다', () => {
      const s = startV2(V, C, { relics: ['REL_monks_calm'], pouch: makePouchV2(Array(5).fill('COM_heater')) });
      assert.equal(tossAs(V, C, s, handInst(s), 'H').state.player.heat, 0);
    });
    test('불씨 잔열도 0', () => {
      const s = startV2(V, C, { relics: ['REL_monks_calm'], playerStatus: { ember: 2 } });
      assert.equal(s.player.heat, 0);
    });
  });

  describe('heatCap(BAL5 수도승 방석) — 열기가 상한을 넘어 오르지 않는다', () => {
    test('🔥3 면 3회 → 열기 2 에서 멈추고, 나머지 토스도 상한 열기로 판정', () => {
      let s = startV2(V, C, { relics: ['REL_heat_cap2'], pouch: makePouchV2(Array(5).fill('COM_bomb')) });
      for (let i = 0; i < 3; i++) s = tossAs(V, C, s, handInst(s), 'H').state;
      assert.equal(s.player.heat, 2);
    });
    test('heat op·불씨 잔열도 상한', () => {
      const s = startV2(V, C, { relics: ['REL_heat_cap2'], pouch: makePouchV2(Array(5).fill('COM_heater')) });
      assert.equal(tossAs(V, C, s, handInst(s), 'H').state.player.heat <= 2, true);
      assert.equal(startV2(V, C, { relics: ['REL_heat_cap2'], playerStatus: { ember: 5 } }).player.heat, 2);
    });
    test('수정자 합산은 가장 낮은 상한(기본 10)', () => {
      assert.equal(C.modifiersFor({ speciesId: 'SP_glim', relics: ['REL_heat_cap2'] }).heatCap, 2);
      assert.equal(C.modifiersFor({ speciesId: 'SP_glim', relics: [] }).heatCap, 10);
    });
  });

  describe('stats.maxHeat — 정산 시점 열기의 최댓값(D8)', () => {
    test('열기 4 로 정산 → maxHeat 4', () => {
      let s = startV2(V, C);
      s = tossAs(V, C, s, handInst(s), 'H').state;
      s = tossAs(V, C, s, handInst(s), 'H').state;
      const res = V.dispatch(C, s, { type: 'cashout' });
      assert.equal(res.state.stats.maxHeat, 4);
      assert.deepEqual(checkV2Invariants(res.state), []);
    });
    test('열기 6 까지 올렸다가 터지고 빈 판 정산 → maxHeat 0', () => {
      let s = startV2(V, C);
      s = tossAs(V, C, s, handInst(s), 'H').state;
      s = tossAs(V, C, s, handInst(s), 'H').state;
      s = tossAs(V, C, s, handInst(s), 'H', { bust: true }).state;
      assert.equal(s.player.heat, 0);
      const res = V.dispatch(C, s, { type: 'cashout' });
      assert.equal(res.state.stats.maxHeat, 0);
    });
  });
});
