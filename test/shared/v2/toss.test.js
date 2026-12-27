// Rules v2 — 면 확률·면 결정·난수 소비(REDESIGN_V2 §4.4 토스 절차 2단계, §4.1 P_MIN/P_MAX·BLESS_PCT·JACKPOT_BASE,
// §4.10 잭팟, 부록 B V6·V16). 계약: docs/API_CONTRACT_V2.md §3·§7.6·§10.
// 구현 전에는 before() 의 동적 import 가 ERR_MODULE_NOT_FOUND 로 실패하는 것이 정상(TDD).
import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';
import { pctRng, scriptedRng, assertNotMutated, assertJsonRoundTrip, eventsOf, firstEvent } from '../../helpers/index.js';
import {
  loadV2, v2Raw, startV2, tossAs, handInst, makePouchV2, stateFor, FACE_R, advanceState, mulberryRng, checkV2Invariants,
} from '../../helpers/v2.js';

let V;
let C;
describe('Rules v2 · toss(면 확률·난수)', () => {
  before(async () => {
    V = await loadV2();
    C = V.createContent(v2Raw());
  });

  describe('§3 headsChance — pH = clamp(heads + merged 5 + 10×축복 − 10×징크스 + headsBonus, 5, 95)', () => {
    test('기본 50', () => assert.equal(V.headsChance({ heads: 50 }), 50));
    test('V16: 축복 1 → 60, 징크스 1 → 40, 둘 다 1 → 50', () => {
      assert.equal(V.headsChance({ heads: 50 }, { blessed: 1 }), 60);
      assert.equal(V.headsChance({ heads: 50 }, { jinx: 1 }), 40);
      assert.equal(V.headsChance({ heads: 50 }, { blessed: 1, jinx: 1 }), 50);
    });
    test('V16: 글림 headsBonus +10 · 축복 1 → 70', () => assert.equal(V.headsChance({ heads: 50 }, { blessed: 1, headsBonus: 10 }), 70));
    test('BLESS_PCT 10: 축복 3 → +30, 징크스 2 → −20', () => {
      assert.equal(V.headsChance({ heads: 40 }, { blessed: 3 }), 70);
      assert.equal(V.headsChance({ heads: 40 }, { jinx: 2 }), 20);
    });
    test('합성 +5', () => assert.equal(V.headsChance({ heads: 50, merged: true }), 55));
    test('상한 95 · 하한 5', () => {
      assert.equal(V.headsChance({ heads: 80 }, { blessed: 6 }), 95);
      assert.equal(V.headsChance({ heads: 20 }, { jinx: 6 }), 5);
      assert.equal(V.headsChance({ heads: 80, merged: true }, { headsBonus: 30 }), 95);
      assert.equal(V.headsChance({ heads: 50 }, { headsBonus: -60 }), 5);
    });
  });

  describe('§3 jackpotChance — pJ = clamp(jackpot(기본 2) + jackpotBonus + merged 3, 0, 50)', () => {
    test('기본 2', () => assert.equal(V.jackpotChance({}), 2));
    test('코인 jackpot 값', () => {
      assert.equal(V.jackpotChance({ jackpot: 10 }), 10);
      assert.equal(V.jackpotChance({ jackpot: 0 }), 0);
    });
    test('합성 +3, 보너스 가산', () => {
      assert.equal(V.jackpotChance({ merged: true }), 5);
      assert.equal(V.jackpotChance({ jackpot: 2 }, { jackpotBonus: 5 }), 7);
    });
    test('상한 50 · 하한 0', () => {
      assert.equal(V.jackpotChance({ jackpot: 50 }, { jackpotBonus: 20 }), 50);
      assert.equal(V.jackpotChance({ jackpot: 2 }, { jackpotBonus: -5 }), 0);
    });
  });

  describe('§3 faceOdds — 만분율', () => {
    test('(50, 2) → H 4900 · T 4900 · J 200', () => assert.deepEqual(V.faceOdds(50, 2), { H: 4900, T: 4900, J: 200 }));
    test('(40, 2) → H 3920 · T 5880 · J 200 (포자 폭탄)', () => assert.deepEqual(V.faceOdds(40, 2), { H: 3920, T: 5880, J: 200 }));
    test('합은 항상 10000', () => {
      for (const pH of [5, 33, 50, 95]) {
        for (const pJ of [0, 2, 17, 50]) {
          const o = V.faceOdds(pH, pJ);
          assert.equal(o.H + o.T + o.J, 10000, `pH ${pH} pJ ${pJ}`);
          for (const k of ['H', 'T', 'J']) assert.ok(Number.isInteger(o[k]));
        }
      }
    });
  });

  describe('§3 rollFace — r1 < pJ → J(1개), 아니면 r2 < pH → H/T(2개)', () => {
    test('r1 1 < pJ 2 → J, 소비 1', () => {
      const rng = pctRng([1]);
      assert.deepEqual(V.rollFace({ pH: 50, pJ: 2 }, rng), { face: 'J', r1: 1, r2: null, used: 1 });
      assert.equal(rng.getState(), 1);
    });
    test('r1 2(= pJ) → 면 판정, r2 49 < 50 → H, 소비 2', () => {
      const rng = pctRng([2, 49]);
      assert.deepEqual(V.rollFace({ pH: 50, pJ: 2 }, rng), { face: 'H', r1: 2, r2: 49, used: 2 });
      assert.equal(rng.getState(), 2);
    });
    test('r2 50(= pH) → T', () => assert.equal(V.rollFace({ pH: 50, pJ: 2 }, pctRng([2, 50])).face, 'T'));
    test('pJ 0 이어도 r1 을 소비한다(r1 0 은 J 아님)', () => {
      const rng = pctRng([0, 10]);
      assert.deepEqual(V.rollFace({ pH: 50, pJ: 0 }, rng), { face: 'H', r1: 0, r2: 10, used: 2 });
    });
    test('pJ 50: r1 49 → J', () => assert.equal(V.rollFace({ pH: 50, pJ: 50 }, pctRng([49])).face, 'J'));
  });

  describe('§3 peekFaces — 상태 변화 없는 미리보기 = 실제 rollFace 연속', () => {
    test('같은 상태에서 3회 미리보기가 실제 3회 rollFace 와 같다', () => {
      const s0 = 123456789;
      const peek = V.peekFaces(s0, 50, 2, 3);
      const rng = mulberryRng(s0);
      const real = [0, 1, 2].map(() => {
        const r = V.rollFace({ pH: 50, pJ: 2 }, rng);
        return { face: r.face, r1: r.r1, r2: r.r2 };
      });
      assert.deepEqual(peek, real);
    });
  });

  describe('§3 rollBust — p == 0 이면 난수 미소비', () => {
    test('p 0 → {bust:false, r:null}, 소비 0', () => {
      const rng = scriptedRng([]);
      assert.deepEqual(V.rollBust(0, rng), { bust: false, r: null });
      assert.equal(rng.getState(), 0);
    });
    test('V2: p 5, r 4 → 터짐 / r 5 → 안전', () => {
      assert.deepEqual(V.rollBust(5, pctRng([4])), { bust: true, r: 4 });
      assert.deepEqual(V.rollBust(5, pctRng([5])), { bust: false, r: 5 });
    });
  });

  describe('§7.6·§10 전투 토스 — 면 결정과 난수 소비', () => {
    test('H 착지: rng.toss 2개 소비, toss 이벤트 r1 99 · r2 0', () => {
      const s = startV2(V, C);
      const { state, events, before: x } = tossAs(V, C, s, handInst(s), 'H');
      assert.equal(state.rng.toss, advanceState(x.rng.toss, 2));
      const ev = firstEvent(events, 'toss');
      assert.equal(ev.face, 'H');
      assert.equal(ev.r1, 99);
      assert.equal(ev.r2, 0);
      assert.equal(ev.pH, 50);
      assert.equal(ev.pJ, 2);
      assert.equal(state.table.at(-1).face, 'H');
    });

    test('T 착지: rng.toss 2개 소비', () => {
      const s = startV2(V, C);
      const { state, before: x } = tossAs(V, C, s, handInst(s), 'T');
      assert.equal(state.rng.toss, advanceState(x.rng.toss, 2));
      assert.equal(state.table.at(-1).face, 'T');
    });

    test('V6: J 착지: rng.toss 1개 소비, r2 null, jackpot 이벤트, stats.jackpots +1, 열기 불변, rng.bust 미소비', () => {
      const s = startV2(V, C, {}, (x) => { x.player.heat = 5; });
      const { state, events, before: x } = tossAs(V, C, s, handInst(s), 'J', { bust: true });
      assert.equal(state.rng.toss, advanceState(x.rng.toss, 1));
      assert.equal(firstEvent(events, 'toss').r2, null);
      assert.equal(eventsOf(events, 'jackpot').length, 1);
      assert.equal(state.stats.jackpots, 1);
      assert.equal(state.player.heat, 5);
      assert.equal(state.rng.bust, x.rng.bust, '잭팟 토스는 판정 없음 → rng.bust 그대로');
      assert.equal(eventsOf(events, 'bustCheck').length, 0);
      assert.equal(state.table.at(-1).heatAdded, 0);
    });

    test('pJ 0 코인도 r1 소비 → H 착지 2개', () => {
      const s = startV2(V, C, { pouch: makePouchV2(Array(5).fill('COM_zero')) });
      const { state, events, before: x } = tossAs(V, C, s, handInst(s), 'H');
      assert.equal(firstEvent(events, 'toss').pJ, 0);
      assert.equal(state.rng.toss, advanceState(x.rng.toss, 2));
    });

    test('V1: 열기 0 · 🔥0 면 → rng.bust 미소비, bustCheck 없음', () => {
      const s = startV2(V, C, { pouch: makePouchV2(Array(5).fill('BAS_shell')) });
      const { state, events, before: x } = tossAs(V, C, s, handInst(s), 'H', { bust: true });
      assert.equal(state.rng.bust, x.rng.bust);
      assert.equal(eventsOf(events, 'bustCheck').length, 0);
      assert.equal(state.player.heat, 0);
    });

    test('열기가 오르면 판정: rng.bust 정확히 1개 소비', () => {
      const s = startV2(V, C);
      const { state, events, before: x } = tossAs(V, C, s, handInst(s), 'H');
      assert.equal(state.rng.bust, advanceState(x.rng.bust, 1));
      assert.equal(eventsOf(events, 'bustCheck').length, 1);
    });

    test('축복·징크스·headsBonus·합성이 toss 이벤트의 pH/pJ 에 반영된다', () => {
      const blessed = startV2(V, C, {}, (x) => { x.player.statuses.blessed = 1; });
      assert.equal(firstEvent(tossAs(V, C, blessed, handInst(blessed), 'H').events, 'toss').pH, 60);
      const jinx = startV2(V, C, {}, (x) => { x.player.statuses.jinx = 2; });
      assert.equal(firstEvent(tossAs(V, C, jinx, handInst(jinx), 'H').events, 'toss').pH, 30);
      const bonus = startV2(V, C, { extraModifiers: [{ headsBonus: 10, jackpotBonus: 5 }] });
      const be = firstEvent(tossAs(V, C, bonus, handInst(bonus), 'H').events, 'toss');
      assert.equal(be.pH, 60);
      assert.equal(be.pJ, 7);
      const merged = startV2(V, C, { pouch: makePouchV2(Array(5).fill('BAS_jab'), { merged: [0, 1, 2, 3, 4] }) });
      const me = firstEvent(tossAs(V, C, merged, handInst(merged), 'H').events, 'toss');
      assert.equal(me.pH, 55);
      assert.equal(me.pJ, 5);
    });

    test('toss 이벤트 필드(계약 §8.1) — v1 필드 없음', () => {
      const s = startV2(V, C, {}, (x) => { x.player.heat = 1; });
      const ev = firstEvent(tossAs(V, C, s, handInst(s), 'H').events, 'toss');
      for (const k of ['inst', 'id', 'handIndex', 'tableIndex', 'order', 'target', 'face', 'pH', 'pJ', 'r1', 'r2', 'heatBefore', 'heatAdded', 'heatAfter', 'streakAt', 'bonus']) {
        assert.ok(k in ev, `toss.${k} 없음`);
      }
      for (const k of ['mode', 'cost', 'called', 'pE', 'hexUsed', 'edge', 'hit', 'miss', 'tripBefore', 'tripAfter', 'luckBefore', 'foresight', 'bustRisk']) {
        assert.ok(!(k in ev), `v1 필드 toss.${k} 가 남아 있다`);
      }
      assert.equal(ev.heatBefore, 1);
      assert.equal(ev.heatAdded, 2);
      assert.equal(ev.heatAfter, 3);
      assert.equal(ev.target, 'e0');
    });
  });

  describe('결정성·상태 왕복·불변성', () => {
    test('같은 상태 + 같은 행동 → 같은 상태·이벤트', () => {
      const s = startV2(V, C);
      const a = V.dispatch(C, structuredClone(s), { type: 'toss', inst: handInst(s) });
      const b = V.dispatch(C, structuredClone(s), { type: 'toss', inst: handInst(s) });
      assert.deepEqual(a, b);
    });
    test('JSON 왕복한 상태에서 같은 행동 → 같은 결과', () => {
      const s = startV2(V, C);
      const back = assertJsonRoundTrip(s);
      assert.deepEqual(V.dispatch(C, back, { type: 'toss', inst: handInst(s) }), V.dispatch(C, s, { type: 'toss', inst: handInst(s) }));
    });
    test('dispatch 는 입력을 바꾸지 않는다 · 결과는 JSON 직렬화 가능 · 불변 조건', () => {
      const s = startV2(V, C);
      const res = assertNotMutated(s, (x) => V.dispatch(C, x, { type: 'toss', inst: handInst(x) }));
      assertJsonRoundTrip(res.state);
      assert.deepEqual(checkV2Invariants(res.state), []);
    });
    test('peekFaces(state.rng.toss) 가 실제 연속 토스 3회의 면과 같다(🔥0 코인 — 판정 없음)', () => {
      let s = startV2(V, C, { pouch: makePouchV2(Array(5).fill('BAS_shell')) });
      const predicted = V.peekFaces(s.rng.toss, 50, 2, 3).map((p) => p.face);
      const actual = [];
      for (let i = 0; i < 3; i++) {
        const res = V.dispatch(C, s, { type: 'toss', inst: handInst(s) });
        actual.push(firstEvent(res.events, 'toss').face);
        s = res.state;
      }
      assert.deepEqual(actual, predicted);
    });
    test('FACE_R 고정 상태 자체 점검(헬퍼)', () => {
      for (const f of ['H', 'T', 'J']) {
        const rng = mulberryRng(stateFor(FACE_R[f]));
        assert.deepEqual(FACE_R[f].map(() => rng.pct()), [...FACE_R[f]]);
      }
    });
  });
});
