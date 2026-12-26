// toss.js — 확률·면·버스트·콜·스트릭·패턴 순수 함수 (계약 §6, RULES §6·§8·§9·§12·§15)
// 기대값은 전부 손으로 계산해 적었다(주석의 식). 난수는 pctRng/scriptedRng(순수) 또는 rngStateFor(실제 mulberry32 상태).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  headsChance, edgeChance, faceOdds, rollFace, peekFaces, effectiveSafe, bustChance, rollBust,
  tripGain, addTrip, tripMult, callResult, callPct, facesMatch, streakAt, streakOf, streakRewards,
  faceString, matchPattern, canPush, tossMode, bustOddsAfter,
} from '../../src/shared/toss.js';
import { createRng } from '../../src/shared/rng.js';
import { DEFAULT_CONSTANTS } from '../../src/shared/constants.js';
import { pctRng, scriptedRng, rngStateFor, assertDeterministic } from '../helpers/index.js';

const K = DEFAULT_CONSTANTS;

// ───────────────────────── §6.1 앞면 확률 ─────────────────────────
// [이름, coin, ctx, 기대 pH]
const HEADS_CASES = [
  ['기본 heads 50', { heads: 50 }, {}, 50],
  ['ctx 생략', { heads: 37 }, undefined, 37],
  ['E5 행운 +10 → 60', { heads: 50 }, { luck: 10 }, 60],
  ['E6 행운 +60 → 상한 95', { heads: 50 }, { luck: 60 }, 95],
  ['E7 행운 −60 → 하한 5', { heads: 50 }, { luck: -60 }, 5],
  ['E8 축복 2·징크스 1 → 55', { heads: 50 }, { blessed: 2, jinx: 1 }, 55],
  ['E9 글리치 1·행운 +40·heads 40 → 40(행운 무시)', { heads: 40 }, { glitch: 1, luck: 40 }, 40],
  ['E11 합성 heads 50 → 55', { heads: 50, merged: true }, {}, 55],
  ['행운 +100 은 +60 으로 잘린 뒤 더함(20+60=80)', { heads: 20 }, { luck: 100 }, 80],
  ['행운 −100 은 −60 으로 잘린 뒤 더함(80−60=20)', { heads: 80 }, { luck: -100 }, 20],
  ['headsBonus +7', { heads: 50 }, { headsBonus: 7 }, 57],
  ['합성 93+5=98 → 95', { heads: 93, merged: true }, {}, 95],
  ['글리치는 합성 +5 는 유지(clamp(55))', { heads: 50, merged: true }, { glitch: 1, luck: -40 }, 55],
  ['글리치는 headsBonus·축복·징크스도 무시', { heads: 50 }, { glitch: 2, headsBonus: 10, blessed: 3, jinx: 1 }, 50],
  ['글리치 + heads 99 → 95', { heads: 99 }, { glitch: 1 }, 95],
  ['글리치 + heads 2 → 5', { heads: 2 }, { glitch: 1 }, 5],
  ['징크스 12: 50−60 → 5', { heads: 50 }, { jinx: 12 }, 5],
  ['축복 12: 50+60 → 95', { heads: 50 }, { blessed: 12 }, 95],
  ['복합 45+5+5−15+2 = 42', { heads: 45 }, { luck: 5, blessed: 1, jinx: 3, headsBonus: 2 }, 42],
  ['행운 −60 + 축복 12 = 50', { heads: 50 }, { luck: -60, blessed: 12 }, 50],
  ['경계 50+45 = 95 정확히', { heads: 50 }, { luck: 45 }, 95],
  ['경계 50+46 = 96 → 95', { heads: 50 }, { luck: 46 }, 95],
  ['경계 50−45 = 5 정확히', { heads: 50 }, { luck: -45 }, 5],
  ['경계 50−46 = 4 → 5', { heads: 50 }, { luck: -46 }, 5],
  ['합성 false 명시', { heads: 50, merged: false }, {}, 50],
];
for (const [name, coin, ctx, want] of HEADS_CASES) {
  test(`RULES §6.1 headsChance: ${name}`, () => {
    const got = ctx === undefined ? headsChance(coin) : headsChance(coin, ctx);
    assert.equal(got, want);
    assert.ok(Number.isInteger(got));
  });
}

test('RULES §6.1 headsChance: K 인자로 P_MAX 를 바꾸면 그 상한을 쓴다', () => {
  assert.equal(headsChance({ heads: 50 }, { luck: 60 }, { ...K, P_MAX: 90 }), 90);
  assert.equal(headsChance({ heads: 50 }, { luck: -60 }, { ...K, P_MIN: 10 }), 10);
});

test('RULES §6.1 headsChance: 입력 객체를 바꾸지 않는다', () => {
  const coin = { heads: 50, merged: true };
  const ctx = { luck: 70, blessed: 1 };
  headsChance(coin, ctx);
  assert.deepEqual(coin, { heads: 50, merged: true });
  assert.deepEqual(ctx, { luck: 70, blessed: 1 });
});

test('RULES §6.1 headsChance: 격자 전체에서 정수이고 [5,95] 안', () => {
  for (let heads = 20; heads <= 80; heads += 15) {
    for (let luck = -80; luck <= 80; luck += 20) {
      for (const jinx of [0, 3, 12]) {
        const p = headsChance({ heads }, { luck, jinx });
        assert.ok(Number.isInteger(p) && p >= 5 && p <= 95, `heads ${heads} luck ${luck} jinx ${jinx} → ${p}`);
      }
    }
  }
});

// ───────────────────────── §6.2 가장자리 확률 ─────────────────────────
const EDGE_CASES = [
  ['coin·ctx 생략 기본 2', {}, undefined, 2],
  ['edge 2', { edge: 2 }, {}, 2],
  ['E11 합성 edge 2 → 5', { edge: 2, merged: true }, {}, 5],
  ['E12 edge 48 + edgeBonus 10 → 50(상한)', { edge: 48 }, { edgeBonus: 10 }, 50],
  ['edge 0', { edge: 0 }, {}, 0],
  ['edge 0 + edgeBonus −5 → 0(하한)', { edge: 0 }, { edgeBonus: -5 }, 0],
  ['edge 20 + edgeBonus 5 → 25', { edge: 20 }, { edgeBonus: 5 }, 25],
  ['합성 edge 20 + mergedEdgeBonus 2 → 20+3+2 = 25', { edge: 20, merged: true }, { mergedEdgeBonus: 2 }, 25],
  ['mergedEdgeBonus 는 합성이 아니면 무시', { edge: 2 }, { mergedEdgeBonus: 4 }, 2],
  ['합성 2 + edgeBonus 3 + 3 + mergedEdgeBonus 1 = 9', { edge: 2, merged: true }, { edgeBonus: 3, mergedEdgeBonus: 1 }, 9],
  ['edge 50', { edge: 50 }, {}, 50],
  ['합성 47+3 = 50', { edge: 47, merged: true }, {}, 50],
  ['합성 48+3 = 51 → 50', { edge: 48, merged: true }, {}, 50],
  ['edge 생략 + 합성 → 기본 2+3 = 5', { merged: true }, {}, 5],
  ['hex 는 보지 않는다', { edge: 2 }, { hex: 3 }, 2],
];
for (const [name, coin, ctx, want] of EDGE_CASES) {
  test(`RULES §6.2 edgeChance: ${name}`, () => {
    const got = ctx === undefined ? edgeChance(coin) : edgeChance(coin, ctx);
    assert.equal(got, want);
  });
}

test('RULES §6.2 edgeChance: K 인자 EDGE_MAX 10 이면 edge 20 → 10', () => {
  assert.equal(edgeChance({ edge: 20 }, {}, { ...K, EDGE_MAX: 10 }), 10);
});

// ───────────────────────── faceOdds(만분율) ─────────────────────────
const ODDS_CASES = [
  [50, 2, { H: 4900, T: 4900, E: 200 }],   // E=200, H=98×50, T=98×50
  [95, 50, { H: 4750, T: 250, E: 5000 }],  // H=50×95, T=50×5
  [5, 0, { H: 500, T: 9500, E: 0 }],
  [60, 5, { H: 5700, T: 3800, E: 500 }],   // 95×60, 95×40
  [55, 5, { H: 5225, T: 4275, E: 500 }],   // 95×55, 95×45
];
for (const [pH, pE, want] of ODDS_CASES) {
  test(`계약 §6 faceOdds(${pH}, ${pE}) → 정수 만분율, 합 10000`, () => {
    const o = faceOdds(pH, pE);
    assert.deepEqual({ H: o.H, T: o.T, E: o.E }, want);
    assert.equal(o.H + o.T + o.E, 10000);
  });
}

// ───────────────────────── §6.3 면 결정 ─────────────────────────
test('RULES §6.3 E1: r1=0.01 → E, r2 미소비(난수 1개)', () => {
  const rng = scriptedRng([0.01, 0.9]);
  const res = rollFace({ pH: 50, pE: 2 }, rng);
  assert.deepEqual(res, { face: 'E', r1: 1, r2: null, used: 1, hexUsed: false });
  assert.equal(rng.getState(), 1);
});

test('RULES §6.3 E2: r1=0.02 → E 아님(2<2 거짓), r2 소비', () => {
  const rng = scriptedRng([0.02, 0.3]);
  const res = rollFace({ pH: 50, pE: 2 }, rng);
  assert.deepEqual(res, { face: 'H', r1: 2, r2: 30, used: 2, hexUsed: false });
  assert.equal(rng.getState(), 2);
});

test('RULES §6.3 E3: r1=0.5, r2=0.49 → H (49<50)', () => {
  const res = rollFace({ pH: 50, pE: 2 }, scriptedRng([0.5, 0.49]));
  assert.equal(res.face, 'H');
  assert.equal(res.r2, 49);
});

test('RULES §6.3 E4: r1=0.5, r2=0.50 → T (50<50 거짓)', () => {
  const res = rollFace({ pH: 50, pE: 2 }, scriptedRng([0.5, 0.5]));
  assert.deepEqual(res, { face: 'T', r1: 50, r2: 50, used: 2, hexUsed: false });
});

test('RULES §15 E5: 행운 +10(pH 60), r2=0.59 → H; r2=60 → T', () => {
  const pH = headsChance({ heads: 50 }, { luck: 10 });
  assert.equal(rollFace({ pH, pE: 2 }, scriptedRng([0.5, 0.59])).face, 'H');
  assert.equal(rollFace({ pH, pE: 2 }, pctRng([50, 60])).face, 'T');
});

test('RULES §6.3 E10: hex 1 → T, 난수 소비 없음, 가장자리 불가', () => {
  const rng = scriptedRng([]); // 소비하면 RNG_EXHAUSTED
  const res = rollFace({ pH: 95, pE: 50, hex: 1 }, rng);
  assert.deepEqual(res, { face: 'T', r1: null, r2: null, used: 0, hexUsed: true });
  assert.equal(rng.getState(), 0);
});

test('RULES §5.14 hex 5 여도 결과는 같고 감소는 호출자 몫(결과에 hex 없음)', () => {
  const res = rollFace({ pH: 50, pE: 2, hex: 5 }, scriptedRng([]));
  assert.deepEqual(res, { face: 'T', r1: null, r2: null, used: 0, hexUsed: true });
});

test('RULES §6.3 E54: hex 생략(리토스) → 정상 굴림, 가장자리 가능', () => {
  const res = rollFace({ pH: 50, pE: 2 }, pctRng([0, 99]));
  assert.equal(res.face, 'E');
  assert.equal(res.hexUsed, false);
});

// [pH, pE, percents, 기대 face, used]
const ROLL_TABLE = [
  [50, 0, [0, 10], 'H', 2],   // pE 0: 0<0 거짓 → r2
  [50, 50, [49], 'E', 1],
  [50, 50, [50, 49], 'H', 2],
  [95, 2, [2, 94], 'H', 2],
  [95, 2, [2, 95], 'T', 2],
  [5, 2, [99, 4], 'H', 2],
  [5, 2, [99, 5], 'T', 2],
  [50, 2, [1, 0], 'E', 1],
  [50, 2, [99, 99], 'T', 2],
  [50, 2, [99, 0], 'H', 2],
];
for (const [pH, pE, ps, face, used] of ROLL_TABLE) {
  test(`RULES §6.3 rollFace pH ${pH} pE ${pE} r=[${ps}] → ${face}(소비 ${used})`, () => {
    const rng = pctRng(ps);
    const res = rollFace({ pH, pE }, rng);
    assert.equal(res.face, face);
    assert.equal(res.used, used);
    assert.equal(rng.getState(), used);
    assert.equal(res.r1, ps[0]);
    assert.equal(res.r2, used === 2 ? ps[1] : null);
  });
}

test('계약 §6 rollFace: pct 없는 rng 는 floor(next×100) 을 쓴다', () => {
  const vals = [0.015, 0.5, 0.3];
  let i = 0;
  const bare = { next: () => vals[i++] };
  assert.equal(rollFace({ pH: 50, pE: 2 }, bare).face, 'E'); // floor(1.5)=1 < 2
  const res = rollFace({ pH: 50, pE: 2 }, bare);             // r1 50, r2 30
  assert.deepEqual(res, { face: 'H', r1: 50, r2: 30, used: 2, hexUsed: false });
});

test('계약 §0.4 rollFace: 같은 난수열 → 같은 결과', () => {
  assertDeterministic(() => rollFace({ pH: 55, pE: 5 }, pctRng([30, 54])));
});

// ───────────────────────── foresight 미리보기 ─────────────────────────
test('RULES §6.3·E55 peekFaces: 실제 상태에서 다음 토스 미리보기(r1 40, r2 12 → H)', () => {
  const s = rngStateFor([40, 12]);
  assert.deepEqual(peekFaces(s, 50, 2), [{ face: 'H', r1: 40, r2: 12 }]);
});

test('E55 peekFaces: 두 번 불러도 같은 값(상태는 숫자, 변하지 않음)', () => {
  const s = rngStateFor([40, 12]);
  assert.deepEqual(peekFaces(s, 50, 2, 1), peekFaces(s, 50, 2, 1));
});

test('RULES §6.3 peekFaces n=2: 가장자리는 값 1개만 쓰고 다음 토스가 이어진다', () => {
  const s = rngStateFor([1, 40, 70]); // 1 → E(1개), 40·70 → T
  assert.deepEqual(peekFaces(s, 50, 2, 2), [
    { face: 'E', r1: 1, r2: null },
    { face: 'T', r1: 40, r2: 70 },
  ]);
});

test('E55 peekFaces 는 실제 rollFace(createRng(s)) 와 같은 결과를 예고한다', () => {
  const s = rngStateFor([1, 77]);
  const [peek] = peekFaces(s, 50, 2);
  const real = rollFace({ pH: 50, pE: 2 }, createRng(s));
  assert.deepEqual(peek, { face: real.face, r1: real.r1, r2: real.r2 });
  assert.equal(peek.face, 'E');
});

// ───────────────────────── §8.2 배드 트립 ─────────────────────────
const SAFE_CASES = [[4, 0, 4], [4, 2, 2], [4, 5, 0], [5, 1, 4], [0, 0, 0], [3, 4, 0]];
for (const [safe, tilt, want] of SAFE_CASES) {
  test(`RULES §8.2 effectiveSafe(${safe}, tilt ${tilt}) = ${want}`, () => {
    assert.equal(effectiveSafe(safe, tilt), want);
  });
}
test('RULES §8.2 effectiveSafe: tilt 생략 = 0', () => {
  assert.equal(effectiveSafe(4), 4);
});

// RULES §8.2 표: safe 4/5/6 × trip 0..12. pBust = trip ≤ safe ? 0 : min(95, 20×(trip−safe))
const BUST_TABLE = {
  4: [0, 0, 0, 0, 0, 20, 40, 60, 80, 95, 95, 95, 95],
  5: [0, 0, 0, 0, 0, 0, 20, 40, 60, 80, 95, 95, 95],
  6: [0, 0, 0, 0, 0, 0, 0, 20, 40, 60, 80, 95, 95],
  0: [0, 20, 40, 60, 80, 95, 95, 95, 95, 95, 95, 95, 95],
};
for (const [safe, row] of Object.entries(BUST_TABLE)) {
  row.forEach((want, trip) => {
    test(`RULES §8.2 표 bustChance(trip ${trip}, safe ${safe}) = ${want}%`, () => {
      assert.equal(bustChance(trip, Number(safe)), want);
    });
  });
}

test('RULES §15 E20: 틸트 2·tripSafe 4·trip 3 → 유효 safe 2 → 20%', () => {
  assert.equal(bustChance(3, effectiveSafe(4, 2)), 20);
});

test('RULES §8.2 bustChance: K 인자(BUST_STEP 10, BUST_CAP 50)', () => {
  const k = { ...K, BUST_STEP: 10, BUST_CAP: 50 };
  assert.equal(bustChance(8, 4, k), 40);
  assert.equal(bustChance(12, 4, k), 50);
});

test('RULES §8.2 E19: pBust 0 → 난수 소비 없음', () => {
  const rng = scriptedRng([]);
  assert.deepEqual(rollBust(0, rng), { bust: false, r: null });
  assert.equal(rng.getState(), 0);
});

test('RULES §8.2 E17: pBust 20, r=0.19 → 버스트(소비 1)', () => {
  const rng = scriptedRng([0.19]);
  assert.deepEqual(rollBust(20, rng), { bust: true, r: 19 });
  assert.equal(rng.getState(), 1);
});

test('RULES §8.2 E18: pBust 20, r=0.20 → 버스트 아님', () => {
  assert.deepEqual(rollBust(20, scriptedRng([0.2])), { bust: false, r: 20 });
});

const ROLL_BUST = [[95, 94, true], [95, 95, false], [95, 99, false], [40, 0, true], [40, 39, true], [40, 40, false]];
for (const [p, r, bust] of ROLL_BUST) {
  test(`RULES §8.2 rollBust(${p}) r ${r} → ${bust ? '버스트' : '안전'}`, () => {
    const rng = pctRng([r]);
    assert.deepEqual(rollBust(p, rng), { bust, r });
    assert.equal(rng.getState(), 1);
  });
}

// ───────────────────────── §3.3-5 트립 가산·§8.3 배수 ─────────────────────────
const TRIP_GAIN = [
  ['기본 1', {}, 1],
  ['E21 냉정 1·코인 trip 1 → 0', { coinTrip: 1, chill: 1 }, 0],
  ['E22 냉정 1·푸시 → 1', { coinTrip: 1, pushed: true, chill: 1 }, 1],
  ['푸시 → 2(PUSH_TRIP)', { pushed: true }, 2],
  ['코인 trip 0 → 0', { coinTrip: 0 }, 0],
  ['코인 trip 0 푸시 → 1', { coinTrip: 0, pushed: true }, 1],
  ['코인 trip 0 냉정 → 0(최소 0)', { coinTrip: 0, chill: 1 }, 0],
  ['코인 trip 3 푸시 → 4', { coinTrip: 3, pushed: true }, 4],
  ['냉정 5 여도 −1 만', { coinTrip: 3, pushed: true, chill: 5 }, 3],
  ['E73 noTrip → 0', { coinTrip: 3, pushed: true, noTrip: true }, 0],
];
for (const [name, o, want] of TRIP_GAIN) {
  test(`RULES §3.3-5 tripGain: ${name}`, () => {
    assert.equal(tripGain(o), want);
  });
}

const ADD_TRIP = [[0, 1, 12, 1], [11, 3, 12, 12], [12, 1, 12, 12], [2, -5, 12, 0], [7, -1, 12, 6]];
for (const [trip, d, , want] of ADD_TRIP) {
  test(`RULES §8.1 addTrip(${trip}, ${d}) = ${want}(0~12)`, () => {
    assert.equal(addTrip(trip, d), want);
  });
}
test('RULES §8.1 addTrip: K TRIP_MAX 8', () => {
  assert.equal(addTrip(7, 3, { ...K, TRIP_MAX: 8 }), 8);
});

const TRIP_MULT = [
  ['기본 10', {}, 10],
  ['E28 trip 3 → 13', { trip: 3 }, 13],
  ['E33 trip 3·과열 2 → 15', { trip: 3, hype: 2 }, 15],
  ['E70 trip 5 → 15', { trip: 5 }, 15],
  ['E73 noTrip·trip 5 → 10', { trip: 5, noTrip: true }, 10],
  ['noTrip 이어도 hype 는 더함', { trip: 5, hype: 2, noTrip: true }, 12],
  ['tripMulBonus 1·trip 12·hype 9 → 32', { trip: 12, hype: 9, tripMulBonus: 1 }, 32],
];
for (const [name, o, want] of TRIP_MULT) {
  test(`RULES §8.3 tripMult: ${name}`, () => {
    assert.equal(tripMult(o), want);
  });
}

// ───────────────────────── §12 콜 ─────────────────────────
const CALLS = [
  [null, 'H', { hit: null, miss: false }],
  [undefined, 'T', { hit: null, miss: false }],
  ['H', 'H', { hit: true, miss: false }],
  ['H', 'T', { hit: false, miss: true }],  // E34
  ['H', 'E', { hit: true, miss: false }],  // E35
  ['T', 'T', { hit: true, miss: false }],
  ['T', 'H', { hit: false, miss: true }],
  ['T', 'E', { hit: true, miss: false }],
];
for (const [called, face, want] of CALLS) {
  test(`RULES §12 callResult(${called}, ${face}) → hit ${want.hit}`, () => {
    assert.deepEqual(callResult(called, face), want);
  });
}

test('RULES §12 callPct: 기본 150, 수정자 가산, K', () => {
  assert.equal(callPct(), 150);
  assert.equal(callPct(50), 200);
  assert.equal(callPct(-20), 130);
  assert.equal(callPct(0, { ...K, CALL_MUL_PCT: 200 }), 200);
});

// ───────────────────────── §9 스트릭 ─────────────────────────
const MATCH = [
  ['H', 'H', true], ['T', 'T', true], ['E', 'E', true], ['H', 'T', false], ['T', 'H', false],
  ['H', 'E', true], ['E', 'H', true], ['T', 'E', true], ['E', 'T', true],
];
test('RULES §9.1 facesMatch: 같은 면 또는 E 와일드(9 조합)', () => {
  for (const [a, b, want] of MATCH) assert.equal(facesMatch(a, b), want, `${a}${b}`);
});

// [면 배열, 기대 streakOf]
const STREAK_OF = [
  [[], 0],
  [['H'], 1],
  [['H', 'H', 'T', 'T', 'T'], 3],
  [['H', 'E', 'T'], 3],          // E38: 인접 쌍 비교라 H…T 도 이어짐
  [['T', 'H'], 1],               // E39
  [['E', 'E'], 2],
  [['E', 'T', 'H'], 1],
  [['H', 'T', 'E'], 2],
  [['H', 'H', 'H'], 3],          // E37
  [['H', 'H', 'H', 'H', 'H'], 5], // E40
  [['H', 'E', 'T', 'H'], 1],
  [['T', 'T', 'T', 'T', 'H', 'H'], 2],
];
for (const [faces, want] of STREAK_OF) {
  test(`RULES §9.1 streakOf([${faces.join(' ')}]) = ${want}`, () => {
    assert.equal(streakOf(faces), want);
  });
}

const STREAK_AT = [
  [['H', 'H', 'H', 'H', 'H'], 4, 5],
  [['H', 'H', 'H', 'H', 'H'], 2, 3],
  [['H', 'H', 'H', 'H', 'H'], 0, 1],
  [['H', 'E', 'T', 'H'], 2, 3],
  [['T', 'T', 'H', 'H'], 2, 1],   // E71: 3번째를 H 로 플립 → 앞이 T 라 1
  [['H'], 1, 0],                  // 범위 밖
  [['H'], -1, 0],
  [[], 0, 0],
];
for (const [faces, i, want] of STREAK_AT) {
  test(`RULES §9.1 streakAt([${faces.join(' ')}], ${i}) = ${want}`, () => {
    assert.equal(streakAt(faces, i), want);
  });
}

const STREAK_REWARDS = [
  [0, 0, { bonus: 0, draw: 0, mojo: 0, calls: 0 }],
  [1, 0, { bonus: 0, draw: 0, mojo: 0, calls: 0 }],   // E39
  [2, 0, { bonus: 2, draw: 0, mojo: 0, calls: 0 }],
  [3, 0, { bonus: 2, draw: 1, mojo: 0, calls: 0 }],   // E37·E38
  [4, 0, { bonus: 2, draw: 1, mojo: 1, calls: 0 }],
  [5, 0, { bonus: 2, draw: 1, mojo: 1, calls: 1 }],   // E40
  [9, 0, { bonus: 2, draw: 1, mojo: 1, calls: 1 }],
  [2, 1, { bonus: 3, draw: 0, mojo: 0, calls: 0 }],   // modifiers.streakBonus
  [1, 1, { bonus: 0, draw: 0, mojo: 0, calls: 0 }],   // 2 미만이면 수정자도 없음
];
for (const [s, mod, want] of STREAK_REWARDS) {
  test(`RULES §9.2 streakRewards(${s}, mod ${mod})`, () => {
    assert.deepEqual(streakRewards(s, mod), want);
  });
}
test('RULES §9.2 streakRewards: 수정자 생략 = 0, K STREAK_BONUS 4', () => {
  assert.deepEqual(streakRewards(3), { bonus: 2, draw: 1, mojo: 0, calls: 0 });
  assert.equal(streakRewards(2, 0, { ...K, STREAK_BONUS: 4 }).bonus, 4);
});

// ───────────────────────── §9.3 패턴 ─────────────────────────
test('계약 §6 faceString: 테이블 순서, miss 포함, face null 건너뜀', () => {
  assert.equal(faceString([]), '');
  assert.equal(faceString([{ face: 'T' }, { face: 'H' }, { face: 'H' }, { face: 'T' }]), 'THHT');
  assert.equal(faceString([{ face: 'H', miss: true }, { face: 'T', miss: false }]), 'HT');
  assert.equal(faceString([{ face: 'H' }, { face: null }, { face: 'E' }]), 'HE');
});

test('RULES §15 E68: pattern HHT — "THHT" 참, "HHTH" 거짓', () => {
  assert.equal(matchPattern('THHT', 'HHT'), true);
  assert.equal(matchPattern('HHTH', 'HHT'), false);
});

const PATTERN_MISC = [
  ['', 'H', false], ['HH', 'HHH', false], ['HHH', 'HH', true], ['HTH', 'HTH', true], ['HHT', 'HH', false],
  ['HE', 'HH', false], ['HE', 'E', true], ['HH', 'E', false], ['HEH', 'HHH', false], ['THE', 'HE', true],
];
for (const [s, p, want] of PATTERN_MISC) {
  test(`RULES §9.3 matchPattern("${s}", "${p}") = ${want} (접미사, E 는 문자 그대로)`, () => {
    assert.equal(matchPattern(s, p), want);
  });
}

// RULES §9.3 콘텐츠 패턴 어휘 11개를 여러 테이블에 대해 전부
const VOCAB = ['HH', 'TT', 'HHH', 'TTT', 'HT', 'TH', 'HTH', 'THT', 'HHT', 'TTH', 'E'];
const VOCAB_TABLES = {
  TTHTHHT: ['HT', 'HHT'],
  HHTTH: ['TH', 'TTH'],
  THTHHH: ['HH', 'HHH'],
  TTHTH: ['TH', 'HTH'],
  HTHT: ['HT', 'THT'],
  HTTT: ['TT', 'TTT'],
  HHE: ['E'],
};
for (const [str, trues] of Object.entries(VOCAB_TABLES)) {
  test(`RULES §9.3 패턴 어휘 11개 × 테이블 "${str}" → 참: ${trues.join(',')}`, () => {
    for (const p of VOCAB) assert.equal(matchPattern(str, p), trues.includes(p), `pattern ${p}`);
  });
}

// ───────────────────────── §3.4 푸시·토스 모드 ─────────────────────────
const PUSH = [
  ['E14 손 [1]·모조 0 → 푸시 가능', [1], 0, true],
  ['E15 손 [0,1]·모조 0 → 불가(0비용 코인)', [0, 1], 0, false],
  ['E16 손 [2,2,2]·모조 1 → 가능', [2, 2, 2], 1, true],
  ['빈 손 → 불가', [], 0, false],
  ['손 [1,2]·모조 1 → 불가(1 ≤ 1)', [1, 2], 1, false],
  ['손 [3]·모조 2 → 가능', [3], 2, true],
  ['손 [2,3]·모조 3 → 불가', [2, 3], 3, false],
];
for (const [name, costs, mojo, want] of PUSH) {
  test(`RULES §3.4 canPush: ${name}`, () => {
    assert.equal(canPush(costs, mojo), want);
  });
}

const MODES = [
  ['E13 cost 1·모조 3 → mojo', 1, 3, [1, 1, 1, 1, 1], 'mojo'],
  ['E14 cost 1·모조 0·손 [1] → push', 1, 0, [1], 'push'],
  ['E15 cost 1·모조 0·손 [0,1] → null', 1, 0, [0, 1], null],
  ['E16 cost 2·모조 1·손 전부 2 → push', 2, 1, [2, 2, 2, 2, 2], 'push'],
  ['cost 0·모조 0 → mojo', 0, 0, [0], 'mojo'],
  ['cost 3·모조 3 → mojo', 3, 3, [3], 'mojo'],
  ['cost 2·모조 1·손 [2,1] → null', 2, 1, [2, 1], null],
];
for (const [name, cost, mojo, costs, want] of MODES) {
  test(`RULES §3.2 tossMode: ${name}`, () => {
    assert.equal(tossMode(cost, mojo, costs), want);
  });
}

// ───────────────────────── bustOddsAfter(UI "다음 토스 배드 트립 n%") ─────────────────────────
const BASE_ODDS = { trip: 0, coinTrip: 1, pushed: false, chill: 0, noTrip: false, tripSafe: 4, tilt: 0 };
const ODDS_AFTER = [
  ['trip 0 → 1: 0%', {}, 0],
  ['E17 trip 4 → 5: 20%', { trip: 4 }, 20],
  ['E19 trip 3 → 4: 0%', { trip: 3 }, 0],
  ['§8.5 첫 푸시 3 → 5: 20%', { trip: 3, pushed: true }, 20],
  ['§8.5 둘째 푸시 5 → 7: 60%', { trip: 5, pushed: true }, 60],
  ['E24 trip 12 → 증가 없음: 0%', { trip: 12 }, 0],
  ['E21 냉정: trip 6 증가 0 → 0%', { trip: 6, chill: 1 }, 0],
  ['E73 noTrip: 0%', { trip: 8, noTrip: true }, 0],
  ['E20 틸트 2: trip 2 → 3 > safe 2: 20%', { trip: 2, tilt: 2 }, 20],
  ['trip 10 + 4 → 12(잘림, 증가함): 95%', { trip: 10, coinTrip: 3, pushed: true }, 95],
  ['tripSafe 5: trip 5 → 6: 20%', { trip: 5, tripSafe: 5 }, 20],
];
for (const [name, o, want] of ODDS_AFTER) {
  test(`계약 §6 bustOddsAfter: ${name}`, () => {
    assert.equal(bustOddsAfter({ ...BASE_ODDS, ...o }), want);
  });
}

test('계약 §6 불변: 모든 함수가 같은 입력에 같은 출력(결정론)', () => {
  assertDeterministic(() => [
    headsChance({ heads: 47, merged: true }, { luck: 13, jinx: 2 }),
    edgeChance({ edge: 7, merged: true }, { edgeBonus: 1 }),
    bustChance(9, effectiveSafe(5, 1)),
    streakOf(['H', 'E', 'T', 'T']),
    streakRewards(4, 1),
    tossMode(2, 1, [2, 3]),
  ]);
});
