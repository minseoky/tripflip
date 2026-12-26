// dsl.js — 조건·스케일·피해식 순수 함수 + DSL 검증 (계약 §5, RULES §7, DATA_SCHEMA §3·§12)
// 기대값은 손으로 계산했다(주석의 식). 단계 허용표는 DATA_SCHEMA §3.1 표를 손으로 옮긴 것(constants.OPS 를 읽지 않음).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  evalCond, computeAmount, attackDamage, blockGain, healAmount, statusKind, clampStatus, battleVar,
  validateEffect, validateCond, validateTrigger,
} from '../../src/shared/dsl.js';
import { loadRealRaw, hasRealContent, assertNotMutated } from '../helpers/index.js';

const codes = (errs) => errs.map((e) => e.code);
const W = (stage, extra = {}) => ({ stage, file: 'coins', id: 'COM_test', path: 'faces.H.payout[0]', ...extra });
const C = (extra = {}) => ({ file: 'coins', id: 'COM_test', path: 'x', ...extra });
const vars = (o) => (name) => o[name];

// ═════════════════════════ §5.1 evalCond ═════════════════════════
// 비교 연산자 6개 × (2,3,4) vs 3
const OP_TABLE = {
  '<': [true, false, false], '<=': [true, true, false], '==': [false, true, false],
  '>=': [false, true, true], '>': [false, false, true], '!=': [true, false, true],
};
for (const [op, wants] of Object.entries(OP_TABLE)) {
  test(`DATA_SCHEMA §3.3 evalCond op "${op}": trip 2/3/4 vs 3 → ${wants}`, () => {
    [2, 3, 4].forEach((v, k) => {
      assert.equal(evalCond({ var: 'trip', op, value: 3 }, vars({ trip: v })), wants[k], `trip ${v}`);
    });
  });
}

test('계약 §5.1 evalCond: getVar 가 undefined → 0', () => {
  assert.equal(evalCond({ var: 'gold', op: '==', value: 0 }, () => undefined), true);
  assert.equal(evalCond({ var: 'gold', op: '>', value: -1 }, () => undefined), true);
});

test('계약 §5.1 evalCond: bool 변수는 1/0', () => {
  assert.equal(evalCond({ var: 'hit', op: '==', value: 1 }, () => true), true);
  assert.equal(evalCond({ var: 'hit', op: '==', value: 0 }, () => false), true);
  assert.equal(evalCond({ var: 'hit', op: '>=', value: 1 }, () => false), false);
});

test('계약 §5.1 evalCond: 음수 값 비교(luck −10 < 0)', () => {
  assert.equal(evalCond({ var: 'luck', op: '<', value: 0 }, vars({ luck: -10 })), true);
});

test('DATA_SCHEMA §3.3 evalCond: {all:[]} 참, {any:[]} 거짓, {not:{all:[]}} 거짓', () => {
  assert.equal(evalCond({ all: [] }, vars({})), true);
  assert.equal(evalCond({ any: [] }, vars({})), false);
  assert.equal(evalCond({ not: { all: [] } }, vars({})), false);
});

test('DATA_SCHEMA §3.3 evalCond: all 하나라도 거짓 → 거짓, any 하나라도 참 → 참', () => {
  const t = { var: 'trip', op: '>=', value: 1 };
  const f = { var: 'trip', op: '>=', value: 9 };
  const g = vars({ trip: 3 });
  assert.equal(evalCond({ all: [t, f] }, g), false);
  assert.equal(evalCond({ all: [t, t] }, g), true);
  assert.equal(evalCond({ any: [f, t] }, g), true);
  assert.equal(evalCond({ any: [f, f] }, g), false);
});

test('DATA_SCHEMA §3.3 evalCond: 중첩 not(any(a>1, pattern HH)) — a 0, 면 HT → 참', () => {
  const c = { not: { any: [{ var: 'a', op: '>', value: 1 }, { pattern: 'HH' }] } };
  assert.equal(evalCond(c, vars({ a: 0 }), () => 'HT'), true);
  assert.equal(evalCond(c, vars({ a: 0 }), () => 'THH'), false);
});

test('RULES §15 E68 evalCond pattern HHT: "THHT" 참, "HHTH" 거짓', () => {
  assert.equal(evalCond({ pattern: 'HHT' }, vars({}), () => 'THHT'), true);
  assert.equal(evalCond({ pattern: 'HHT' }, vars({}), () => 'HHTH'), false);
});

test('계약 §5.1 evalCond pattern: getFaces 생략 = 빈 문자열 → 거짓', () => {
  assert.equal(evalCond({ pattern: 'H' }, vars({})), false);
});

test('RULES §9.3 evalCond pattern "E" 는 문자 그대로(와일드 아님)', () => {
  assert.equal(evalCond({ pattern: 'E' }, vars({}), () => 'HE'), true);
  assert.equal(evalCond({ pattern: 'E' }, vars({}), () => 'HH'), false);
});

// ═════════════════════════ §5.1 computeAmount (RULES §7.4) ═════════════════════════
// [이름, effect, 변수, opts, 기대 {n, times, consume}]
const AMOUNT = [
  ['n 만', { op: 'damage', n: 6 }, {}, undefined, { n: 6, times: 1, consume: [] }],
  ['n 생략 → 0', { op: 'damage' }, {}, undefined, { n: 0, times: 1, consume: [] }],
  ['stacks 3 × n 2 = 6', { op: 'damage', n: 2 }, {}, { stacks: 3 }, { n: 6, times: 1, consume: [] }],
  ['E70 n 0 + trip 5 × 2 = 10', { op: 'damage', n: 0, scale: { by: 'trip', mul: 2 } }, { trip: 5 }, undefined, { n: 10, times: 1, consume: [] }],
  ['div: 1 + floor(5/2) = 3', { op: 'block', n: 1, scale: { by: 'tableCount', div: 2 } }, { tableCount: 5 }, undefined, { n: 3, times: 1, consume: [] }],
  ['mul·div: floor(3×3/2) = 4', { op: 'damage', n: 0, scale: { by: 'trip', mul: 3, div: 2 } }, { trip: 3 }, undefined, { n: 4, times: 1, consume: [] }],
  ['min 2: 0 + (−10) → 2', { op: 'damage', n: 0, scale: { by: 'luck', min: 2 } }, { luck: -10 }, undefined, { n: 2, times: 1, consume: [] }],
  ['기본 min 0: 음수 → 0', { op: 'damage', n: 0, scale: { by: 'luck' } }, { luck: -10 }, undefined, { n: 0, times: 1, consume: [] }],
  ['음수 floor: 5 + floor(−4/3) = 5 + (−2) = 3', { op: 'damage', n: 5, scale: { by: 'luck', div: 3 } }, { luck: -4 }, undefined, { n: 3, times: 1, consume: [] }],
  ['max 25: 4×10 = 40 → 25', { op: 'damage', n: 0, scale: { by: 'streak', mul: 10, max: 25 } }, { streak: 4 }, undefined, { n: 25, times: 1, consume: [] }],
  ['기본 max 999', { op: 'damage', n: 0, scale: { by: 'trip', mul: 1000 } }, { trip: 2 }, undefined, { n: 999, times: 1, consume: [] }],
  ['abs: |−12| = 12', { op: 'damage', n: 0, scale: { by: 'luck', abs: true } }, { luck: -12 }, undefined, { n: 12, times: 1, consume: [] }],
  ['stacks 는 n 에만: 2×2 + 3 = 7', { op: 'damage', n: 2, scale: { by: 'trip' } }, { trip: 3 }, { stacks: 2 }, { n: 7, times: 1, consume: [] }],
  ['consume:true 소스 목록', { op: 'damage', n: 0, scale: { by: 'block', consume: true } }, { block: 7 }, undefined, { n: 7, times: 1, consume: ['block'] }],
  ['times 3', { op: 'damage', n: 4, times: 3 }, {}, undefined, { n: 4, times: 3, consume: [] }],
  ['timesScale: 1 + heads 4 = 5', { op: 'damage', n: 3, times: 1, timesScale: { by: 'headsOnTable' } }, { headsOnTable: 4 }, undefined, { n: 3, times: 5, consume: [] }],
  ['timesScale div: 2 + floor(5/2) = 4', { op: 'damage', n: 3, times: 2, timesScale: { by: 'tableCount', div: 2 } }, { tableCount: 5 }, undefined, { n: 3, times: 4, consume: [] }],
  ['timesScale max 3: 1 + 10 → 3', { op: 'damage', n: 3, timesScale: { by: 'tableCount', max: 3 } }, { tableCount: 10 }, undefined, { n: 3, times: 3, consume: [] }],
  ['consume 순서 scale → timesScale', { op: 'damage', n: 0, scale: { by: 'trip', consume: true }, timesScale: { by: 'mojo', consume: true } }, { trip: 1, mojo: 2 }, undefined, { n: 1, times: 3, consume: ['trip', 'mojo'] }],
  ['consume 중복 제거', { op: 'damage', n: 0, scale: { by: 'trip', consume: true }, timesScale: { by: 'trip', consume: true } }, { trip: 2 }, undefined, { n: 2, times: 3, consume: ['trip'] }],
  ['consume:false 소스는 목록에 없음', { op: 'damage', n: 0, scale: { by: 'trip', consume: false } }, { trip: 2 }, undefined, { n: 2, times: 1, consume: [] }],
  ['targetStatus:weak consume', { op: 'damage', n: 0, scale: { by: 'targetStatus:weak', consume: true } }, { 'targetStatus:weak': 3 }, undefined, { n: 3, times: 1, consume: ['targetStatus:weak'] }],
  ['scale 없으면 음수 n 그대로(luck −5)', { op: 'luck', n: -5 }, {}, undefined, { n: -5, times: 1, consume: [] }],
];
for (const [name, eff, v, opts, want] of AMOUNT) {
  test(`RULES §7.4 computeAmount: ${name}`, () => {
    const got = opts === undefined ? computeAmount(eff, vars(v)) : computeAmount(eff, vars(v), opts);
    assert.deepEqual({ n: got.n, times: got.times, consume: got.consume }, want);
  });
}

test('계약 §5.1 computeAmount: effect 를 바꾸지 않는다', () => {
  assertNotMutated({ op: 'damage', n: 2, scale: { by: 'trip', consume: true } }, (e) => computeAmount(e, vars({ trip: 4 }), { stacks: 2 }));
});

// ═════════════════════════ §5.1 attackDamage (RULES §7.1 순서: 힘 → 콜 → 트립 → 약화 → 취약 → takenPct → 표적 → 감산) ═════════════════════════
const ATTACK = [
  ['E28 6, trip 3 → floor(6×13/10)=7', 6, { mult: 13 }, 7],
  ['E29 6, 콜, trip 3 → 9 → 11', 6, { hit: true, mult: 13 }, 11],
  ['E31 6, trip 3, 약화, 취약 → 7 → 5 → 7', 6, { mult: 13, weak: 1, vulnerable: 1 }, 7],
  ['E32 base 8(6+보너스 2), 힘 1, trip 0 → 9', 8, { strength: 1, mult: 10 }, 9],
  ['E33 10, mult 15 → 15', 10, { mult: 15 }, 15],
  ['E70 base 10, trip 5 → 15', 10, { mult: 15 }, 15],
  ['옵션 생략 → base', 6, undefined, 6],
  ['힘 3', 6, { strength: 3 }, 9],
  ['음수 힘 → 0 미만은 0', 6, { strength: -10 }, 0],
  ['콜 callPct 200', 6, { hit: true, callPct: 200 }, 12],
  ['콜 7 → floor(10.5)=10', 7, { hit: true }, 10],
  ['약화만 10 → 7', 10, { weak: 1 }, 7],
  ['취약만 10 → 15', 10, { vulnerable: 2 }, 15],
  ['§20 #15 takenPct 는 취약 뒤·표적 앞: 10→15→7→+3=10', 10, { vulnerable: 1, takenPct: 50, marked: 3 }, 10],
  ['표적 +2', 5, { marked: 2 }, 7],
  ['표적은 배율 뒤 가산: 10 취약 → 15 + 2 = 17', 10, { vulnerable: 1, marked: 2 }, 17],
  ['순서: 약화 → 취약 (5 → 3 → 4; 반대면 5)', 5, { weak: 1, vulnerable: 1 }, 4],
  ['순서: 콜 → 트립 (9 → 13 → 14; 반대면 13)', 9, { hit: true, mult: 11 }, 14],
  ['순서: 힘 → 콜 (5+1=6 → 9; 반대면 8)', 5, { strength: 1, hit: true }, 9],
  ['mult null 이면 트립 생략', 7, { mult: null }, 7],
  ['플레이어 대상 flat 3: 10 → 7', 10, { toPlayer: true, flat: 3 }, 7],
  ['플레이어 대상 flat 이 커도 보정 전 ≥1 이면 최소 1', 2, { toPlayer: true, flat: 5 }, 1],
  ['플레이어 대상 보정 전 0 이면 0', 0, { toPlayer: true, flat: 5 }, 0],
  ['toPlayer 아니면 flat 무시', 10, { flat: 3 }, 10],
  ['플레이어 대상: 취약 뒤 감산 15 − 4 = 11', 10, { vulnerable: 1, toPlayer: true, flat: 4 }, 11],
];
for (const [name, base, o, want] of ATTACK) {
  test(`RULES §7.1 attackDamage: ${name}`, () => {
    const got = o === undefined ? attackDamage(base) : attackDamage(base, o);
    assert.equal(got, want);
    assert.ok(Number.isInteger(got));
  });
}

// ═════════════════════════ blockGain (RULES §7.3) / healAmount ═════════════════════════
const BLOCK = [
  ['E30 6, 콜 → 9(트립 배수 없음)', 6, { hit: true }, 9],
  ['기본', 5, undefined, 5],
  ['민첩 2', 5, { dex: 2 }, 7],
  ['음수 민첩 → 0', 3, { dex: -5 }, 0],
  ['허약 8 → 6', 8, { frail: 1 }, 6],
  ['콜 + 허약 6 → 9 → 6', 6, { hit: true, frail: 1 }, 6],
  ['순서: 민첩 → 콜 (6 → 9; 반대면 8)', 5, { dex: 1, hit: true }, 9],
  ['순서: 콜 → 허약 (5 → 7 → 5; 반대면 4)', 5, { hit: true, frail: 1 }, 5],
  ['callPct 200', 6, { hit: true, callPct: 200 }, 12],
  ['mult 는 방어에 영향 없음', 6, { mult: 15 }, 6],
];
for (const [name, n, o, want] of BLOCK) {
  test(`RULES §7.3 blockGain: ${name}`, () => {
    assert.equal(o === undefined ? blockGain(n) : blockGain(n, o), want);
  });
}

const HEAL = [
  ['E69 4, 콜 → 6', 4, { hit: true }, 6],
  ['기본 4', 4, undefined, 4],
  ['5, 콜 → 7', 5, { hit: true }, 7],
  ['5, 콜 200% → 10', 5, { hit: true, callPct: 200 }, 10],
  ['음수 → 0', -3, undefined, 0],
];
for (const [name, n, o, want] of HEAL) {
  test(`RULES §12 healAmount: ${name}`, () => {
    assert.equal(o === undefined ? healAmount(n) : healAmount(n, o), want);
  });
}

// ═════════════════════════ statusKind / clampStatus (RULES §5) ═════════════════════════
test('RULES §5 statusKind: buff 7종·debuff 11종', () => {
  for (const k of ['strength', 'dexterity', 'spikes', 'regen', 'blessed', 'chill', 'hype']) assert.equal(statusKind(k), 'buff', k);
  for (const k of ['weak', 'vulnerable', 'frail', 'melt', 'stun', 'marked', 'jinx', 'glitch', 'hex', 'dazed', 'tilt']) assert.equal(statusKind(k), 'debuff', k);
});

const CLAMP = [
  ['stun', 3, 1], ['tilt', 9, 4], ['strength', -120, -99], ['weak', -2, 0], ['blessed', 13, 12], ['dazed', 7, 5],
  ['glitch', 10, 9], ['hex', 9, 9], ['weak', 100, 99], ['dexterity', -5, -5], ['jinx', 12, 12], ['chill', 10, 9],
];
for (const [k, v, want] of CLAMP) {
  test(`RULES §5 clampStatus(${k}, ${v}) = ${want}`, () => {
    assert.equal(clampStatus(k, v), want);
  });
}

// ═════════════════════════ §5.3 battleVar (계약 §8.3 모양의 손 상태) ═════════════════════════
const coinInst = (inst, extra = {}) => ({ inst, id: 'BAS_jab', up: { H: 0, T: 0 }, merged: false, temp: false, ...extra });
const tableCoin = (inst, face, order, streak) => ({
  ...coinInst(inst), face, called: null, hit: null, miss: false, pushed: false, bonus: 0, order, streakAt: streak, target: 'e0',
});
function makeState() {
  return {
    v: 1, kind: 'normal', turn: 2, phase: 'toss', outcome: null,
    rng: { toss: 1, bust: 2, combat: 3 }, speciesId: null,
    player: {
      hp: 50, maxHp: 70, block: 4, mojo: 2, luck: -10, luckBase: 0, trip: 5, tripSafe: 4, callsLeft: 1,
      statuses: { strength: 2, tilt: 1 }, visions: [], foresight: 1, vibeShield: 0, alive: true,
    },
    enemies: [
      { instId: 'e0', id: 'EN_slime_slot', slot: 0, hp: 12, maxHp: 24, block: 3, statuses: { weak: 2 }, intent: { move: 'pull' }, aiState: { i: 0 }, alive: true, spawnedTurn: 0 },
      { instId: 'e1', id: 'EN_spore_puff', slot: 1, hp: 0, maxHp: 18, block: 0, statuses: {}, intent: null, aiState: { i: 0 }, alive: false, spawnedTurn: 0 },
    ],
    drawPile: [coinInst('k9')],
    hand: [coinInst('k6'), coinInst('k7'), coinInst('k8')],
    discardPile: [], vanishPile: [],
    // 면 H E T T: streakAt 1,2,3,4
    table: [tableCoin('k1', 'H', 1, 1), tableCoin('k2', 'E', 2, 2), tableCoin('k3', 'T', 3, 3), tableCoin('k4', 'T', 4, 4)],
    items: [null, null, null], relics: ['REL_insurance'], relicUses: {}, sealed: [],
    modifiers: {
      maxHp: 0, mojoPerTurn: 0, firstTurnMojo: 0, drawPerTurn: 0, firstTurnDraw: 0, handMax: 0, tableMax: 0,
      luckBase: 0, luckPerTurn: 0, headsBonus: 0, edgeBonus: 0, mergedEdgeBonus: 0, tripSafe: 0, tripMulBonus: 0,
      calls: 0, callMulPct: 0, streakBonus: 0, keepBlockPct: 0, bustDamagePct: 100, tailsBonus: 0, headsPayoutBonus: 0,
      payoutBonus: 0, damageTakenFlat: 0, damageTakenPct: 100, shopDiscountPct: 0, rewardChoices: 0,
      rarityDelta: { common: 0, uncommon: 0, rare: 0 }, restHealBonus: 0, goldBonusPct: 0, skipGoldBonus: 0, itemSlots: 0,
      ignoreFirstVibe: 0, tiltImmune: false, noTrip: false, dazedOnBust: 0, swapAllFaces: false, vibeReveal: false,
      startSpikes: 0, startForesight: 0,
    },
    enemyScale: { hpPct: 100, bossHpPct: 100, bossDmgPct: 100, strength: 0, houseHp: null, sealRelic: false },
    flags: [], pending: null, queue: [],
    counters: { temp: 0, enemy: 2, order: 4 },
    turnStats: { busts: 0, tosses: 4, heads: 1, tails: 2, edges: 1 },
    lastTurn: { busts: 1, tosses: 3, heads: 2, tails: 1, edges: 0 },
    stats: {
      tosses: 7, heads: 3, tails: 3, edges: 1, busts: 1, maxStreak: 4, maxTrip: 5, calls: 0, callHits: 0, callStreak: 0,
      maxCallStreak: 0, maxLuck: 0, minLuck: -10, maxCashoutTrip: 0, allHeads5: 0, allTails5: 0, cashouts: 1, killed: [],
    },
    goldDelta: 0, pouchAdds: [], rewind: null, result: null, x: {},
  };
}
const PCTX = { subject: 'player', owner: 'player', target: 'e0', stacks: 2, coin: null, source: { kind: 'relic', id: 'REL_insurance', inst: null }, allowChoice: false, depth: 0 };
const COINCTX = { ...PCTX, coin: { inst: 'k3', face: 'T', stage: 'P', hit: true, called: true, pushed: false, bonusLeft: 0, half: false }, source: { kind: 'coin', id: 'BAS_jab', inst: 'k3' } };
const ECTX = { ...PCTX, subject: 'e0', owner: 'e0', target: 'player', source: { kind: 'enemy', id: 'EN_slime_slot', inst: null } };

// [변수, ctx, 기대]
const BVARS = [
  ['trip', PCTX, 5], ['luck', PCTX, -10], ['mojo', PCTX, 2], ['callsLeft', PCTX, 1], ['calls', PCTX, 1],
  ['tripSafe', PCTX, 3],            // 유효 safe = max(0, 4 − tilt 1)
  ['foresight', PCTX, 1], ['handSize', PCTX, 3],
  ['streak', PCTX, 4],              // H E T T: 인접 쌍 모두 일치
  ['headsOnTable', PCTX, 1], ['tailsOnTable', PCTX, 2], ['edgesOnTable', PCTX, 1], ['tableCount', PCTX, 4],
  ['block', PCTX, 4], ['strength', PCTX, 2], ['hp', PCTX, 50], ['maxHp', PCTX, 70], ['missingHp', PCTX, 20],
  ['hpPct', PCTX, 71],              // floor(5000/70)
  ['targetHp', PCTX, 12], ['targetHpPct', PCTX, 50], ['targetStatus:weak', PCTX, 2], ['targetStatus:vulnerable', PCTX, 0],
  ['turn', PCTX, 2], ['enemyCount', PCTX, 1],
  ['lastFace', PCTX, 2],            // 마지막 T
  ['stacks', PCTX, 2], ['hasRelic:REL_insurance', PCTX, 1], ['hasRelic:REL_mojo_jar', PCTX, 0],
  ['face', PCTX, 0], ['called', PCTX, 0], ['streakAt', PCTX, 0],
  ['face', COINCTX, 2], ['called', COINCTX, 1], ['hit', COINCTX, 1], ['pushed', COINCTX, 0], ['streakAt', COINCTX, 3],
  ['hp', ECTX, 12], ['block', ECTX, 3], ['strength', ECTX, 0], ['hpPct', ECTX, 50], ['missingHp', ECTX, 12],
  ['playerTrip', ECTX, 5], ['playerLuck', ECTX, -10], ['playerBlock', ECTX, 4], ['playerHpPct', ECTX, 71],
  ['lastTurnBusts', ECTX, 1], ['lastTurnTosses', ECTX, 3], ['lastTurnHeads', ECTX, 2], ['lastTurnTails', ECTX, 1], ['lastTurnEdges', ECTX, 0],
  ['targetHp', { ...PCTX, target: 'e1' }, 0],   // 죽은 대상 → 0
];
for (const [name, ctx, want] of BVARS) {
  const who = ctx === ECTX ? '적 주체' : ctx === COINCTX ? '코인 문맥' : '플레이어';
  test(`계약 §5.3 battleVar ${name} (${who}${ctx.target === 'e1' ? ', 죽은 대상' : ''}) = ${want}`, () => {
    assert.equal(battleVar(makeState(), ctx, name), want);
  });
}

test('계약 §5.3 battleVar: 상태를 바꾸지 않는다', () => {
  assertNotMutated(makeState(), (s) => ['trip', 'streak', 'targetStatus:weak', 'hpPct'].map((n) => battleVar(s, PCTX, n)));
});

// ═════════════════════════ §5.6 validateEffect — 단계 표 ═════════════════════════
// op → 최소 유효 예시
const EX = {
  damage: { op: 'damage', n: 6 }, block: { op: 'block', n: 5 }, heal: { op: 'heal', n: 4 }, loseHp: { op: 'loseHp', n: 2 },
  maxHp: { op: 'maxHp', n: 3 }, apply: { op: 'apply', status: 'weak', n: 1 }, cleanse: { op: 'cleanse', status: 'debuffs' },
  doubleStatus: { op: 'doubleStatus', status: 'weak' }, draw: { op: 'draw', n: 1 }, mojo: { op: 'mojo', n: 1 },
  luck: { op: 'luck', n: 5 }, trip: { op: 'trip', n: 1 }, calls: { op: 'calls', n: 1 },
  flip: { op: 'flip', target: 'last' }, retoss: { op: 'retoss', target: 'last' }, clone: { op: 'clone', target: 'last' },
  vanishCoin: { op: 'vanishCoin', from: 'hand', n: 1, select: 'random' }, discard: { op: 'discard', n: 1, select: 'random' },
  addCoin: { op: 'addCoin', coin: 'BAS_jab', to: 'hand' }, foresee: { op: 'foresee', n: 1 },
  summon: { op: 'summon', enemy: 'EN_slime_slot' }, gold: { op: 'gold', n: 10 }, relic: { op: 'relic', kind: 'common' },
  item: { op: 'item' }, coinChoice: { op: 'coinChoice', count: 3 }, upgradeFace: { op: 'upgradeFace', scope: 'choose', face: 'any' },
  removeCoin: { op: 'removeCoin', scope: 'choose' }, mergeCoin: { op: 'mergeCoin' }, transformCoin: { op: 'transformCoin', scope: 'random' },
  swapFaces: { op: 'swapFaces', scope: 'choose' }, combat: { op: 'combat', encounter: ['EN_slime_slot'] },
  setFlag: { op: 'setFlag', flag: 'met_dealer' }, modifier: { op: 'modifier', key: 'luckBase', n: 5 },
};
const exFor = (op, stage) => (op === 'addCoin' && stage === 'R' ? { op: 'addCoin', coin: 'BAS_jab', to: 'pouch' } : EX[op]);
// DATA_SCHEMA §3.1 단계 열(I·P·B·R) + T 허용 여부
const STAGES = {
  damage: ['PB', true], block: ['PB', true], heal: ['PBR', true], loseHp: ['IPBR', true], maxHp: ['PR', true],
  apply: ['IPB', true], cleanse: ['IPB', true], doubleStatus: ['P', true], draw: ['I', true], mojo: ['I', true],
  luck: ['IB', true], trip: ['I', true], calls: ['I', true], flip: ['I', true], retoss: ['I', true], clone: ['I', true],
  vanishCoin: ['I', true], discard: ['I', true], addCoin: ['IR', true], foresee: ['IR', true], summon: ['B', true],
  gold: ['PR', true], relic: ['R', false], item: ['R', true], coinChoice: ['R', false], upgradeFace: ['R', false],
  removeCoin: ['R', false], mergeCoin: ['R', false], transformCoin: ['R', false], swapFaces: ['R', false],
  combat: ['R', false], setFlag: ['R', false], modifier: ['R', false],
};
for (const [op, [allowed, inT]] of Object.entries(STAGES)) {
  test(`DATA_SCHEMA §3.1 validateEffect ${op}: 단계 ${allowed}${inT ? '+T' : ''} 만 허용, 그 밖 OP_STAGE`, () => {
    for (const st of ['I', 'P', 'B', 'R', 'T']) {
      const ok = st === 'T' ? inT : allowed.includes(st);
      const errs = codes(validateEffect(exFor(op, st), W(st)));
      if (ok) assert.deepEqual(errs, [], `${op} @${st}`);
      else assert.ok(errs.includes('OP_STAGE'), `${op} @${st}: ${errs}`);
    }
  });
}

const VISION_OK = { op: 'vision', triggers: [{ on: 'tossed', filter: { face: 'H' }, effects: [{ op: 'luck', n: 5 }] }] };
test('DATA_SCHEMA §3.1 vision: instant(I) 에서 유효', () => {
  assert.deepEqual(codes(validateEffect(VISION_OK, W('I'))), []);
});
for (const st of ['P', 'T', 'ITEM']) {
  test(`계약 §4.3 VISION_SHAPE: instant 밖(${st})의 vision`, () => {
    assert.ok(codes(validateEffect(VISION_OK, W(st))).includes('VISION_SHAPE'));
  });
}
test('계약 §4.3 VISION_SHAPE: 비전 트리거 on 이 비전 소유 불가(combatStart·shuffle)', () => {
  for (const on of ['combatStart', 'shuffle', 'playerBust']) {
    const eff = { op: 'vision', triggers: [{ on, effects: [{ op: 'luck', n: 5 }] }] };
    assert.ok(codes(validateEffect(eff, W('I'))).includes('VISION_SHAPE'), on);
  }
});
test('DATA_SCHEMA §3.4 비전 트리거 beforeBust 는 소유 가능(v)', () => {
  const eff = { op: 'vision', triggers: [{ on: 'beforeBust', effects: [{ op: 'cancelBust' }] }] };
  assert.deepEqual(codes(validateEffect(eff, W('I'))), []);
});
test('계약 §5.6 비전 트리거 효과는 stage T: 런 op relic → OP_STAGE', () => {
  const eff = { op: 'vision', triggers: [{ on: 'tossed', effects: [{ op: 'relic', kind: 'common' }] }] };
  assert.ok(codes(validateEffect(eff, W('I'))).includes('OP_STAGE'));
});
test('계약 §4.3 UNKNOWN_TRIGGER: 비전 트리거 on 이 표 밖', () => {
  const eff = { op: 'vision', triggers: [{ on: 'explode', effects: [{ op: 'luck', n: 5 }] }] };
  assert.ok(codes(validateEffect(eff, W('I'))).includes('UNKNOWN_TRIGGER'));
});

for (const op of ['cancelBust', 'keepTable']) {
  test(`계약 §4.3 BUST_OP: ${op} 는 X(beforeBust) 에서만`, () => {
    assert.deepEqual(codes(validateEffect({ op }, W('X'))), []);
    for (const st of ['I', 'P', 'T', 'M']) {
      assert.ok(codes(validateEffect({ op }, W(st))).includes('BUST_OP'), `${op} @${st}`);
    }
  });
}

test('계약 §5.6 stage X = T + cancelBust/keepTable: damage 허용, relic 거부', () => {
  assert.deepEqual(codes(validateEffect(EX.damage, W('X'))), []);
  assert.ok(codes(validateEffect(EX.relic, W('X'))).includes('OP_STAGE'));
});

test('계약 §5.6 stage M = I + rewindTurn: rewindTurn·flip 허용, damage·gold 거부', () => {
  assert.deepEqual(codes(validateEffect({ op: 'rewindTurn' }, W('M'))), []);
  assert.deepEqual(codes(validateEffect(EX.flip, W('M'))), []);
  assert.ok(codes(validateEffect(EX.damage, W('M'))).includes('OP_STAGE'));
  assert.ok(codes(validateEffect(EX.gold, W('M'))).includes('OP_STAGE'));
});

test('DATA_SCHEMA §3.1 rewindTurn: M 밖(I·P·T)이면 OP_STAGE', () => {
  for (const st of ['I', 'P', 'T']) assert.ok(codes(validateEffect({ op: 'rewindTurn' }, W(st))).includes('OP_STAGE'), st);
});

test('계약 §20 #43 stage ITEM = I∪P: damage·draw·flip·gold·maxHp·doubleStatus 허용, summon·relic 거부', () => {
  for (const op of ['damage', 'draw', 'flip', 'gold', 'maxHp', 'doubleStatus', 'luck']) {
    assert.deepEqual(codes(validateEffect(EX[op], W('ITEM'))), [], op);
  }
  for (const op of ['summon', 'relic']) assert.ok(codes(validateEffect(EX[op], W('ITEM'))).includes('OP_STAGE'), op);
});

// ── if / repeat 재귀 ──
const IF_DMG = { op: 'if', cond: { var: 'trip', op: '>=', value: 3 }, then: [{ op: 'damage', n: 5 }] };
test('DATA_SCHEMA §3.1 if: 내부 op 의 단계로 검사(P 허용, I 거부)', () => {
  assert.deepEqual(codes(validateEffect(IF_DMG, W('P'))), []);
  assert.ok(codes(validateEffect(IF_DMG, W('I'))).includes('OP_STAGE'));
});
test('DATA_SCHEMA §3.1 if: else 가지도 검사', () => {
  const eff = { ...IF_DMG, else: [{ op: 'relic', kind: 'common' }] };
  assert.ok(codes(validateEffect(eff, W('P'))).includes('OP_STAGE'));
});
test('DATA_SCHEMA §3.1 repeat: draw 는 I 허용, P 거부', () => {
  const eff = { op: 'repeat', n: 2, effects: [{ op: 'draw', n: 1 }] };
  assert.deepEqual(codes(validateEffect(eff, W('I'))), []);
  assert.ok(codes(validateEffect(eff, W('P'))).includes('OP_STAGE'));
});
test('계약 §4.3 OP_STAGE: if → repeat → if 깊은 곳까지 재귀', () => {
  const eff = { op: 'if', cond: { all: [] }, then: [{ op: 'repeat', n: 2, effects: [{ op: 'if', cond: { pattern: 'HH' }, then: [{ op: 'summon', enemy: 'EN_slime_slot' }] }] }] };
  assert.ok(codes(validateEffect(eff, W('P'))).includes('OP_STAGE'));
});
test('계약 §5.6 if 의 cond 도 검사: 알 수 없는 var → UNKNOWN_COND_VAR', () => {
  const eff = { op: 'if', cond: { var: 'wealth', op: '>', value: 1 }, then: [{ op: 'damage', n: 1 }] };
  assert.ok(codes(validateEffect(eff, W('P'))).includes('UNKNOWN_COND_VAR'));
});
test('계약 §4.2 ValidationError: file·id 를 where 에서 가져온다', () => {
  const errs = validateEffect({ op: 'damage', n: 1 }, W('I', { file: 'relics', id: 'REL_x' }));
  assert.ok(errs.length >= 1);
  assert.equal(errs[0].file, 'relics');
  assert.equal(errs[0].id, 'REL_x');
});
test('계약 §0.3 validateEffect: 입력을 바꾸지 않고 throw 하지 않는다', () => {
  const eff = { op: 'if', cond: { var: 'x?', op: '~', value: 1 }, then: [{ op: 'nope' }], else: [{ op: 'damage', n: 1, scale: { by: 'zzz' } }] };
  const errs = assertNotMutated(eff, (e) => validateEffect(e, W('P')));
  assert.ok(Array.isArray(errs) && errs.length >= 1);
});

// ── 인자 검사 ──
test('계약 §4.3 UNKNOWN_OP', () => {
  assert.ok(codes(validateEffect({ op: 'explode', n: 1 }, W('P'))).includes('UNKNOWN_OP'));
});
test('계약 §4.3 UNKNOWN_STATUS: apply·cleanse 의 알 수 없는 상태', () => {
  assert.ok(codes(validateEffect({ op: 'apply', status: 'burn', n: 1 }, W('P'))).includes('UNKNOWN_STATUS'));
  assert.ok(codes(validateEffect({ op: 'cleanse', status: 'burn' }, W('P'))).includes('UNKNOWN_STATUS'));
});
test('DATA_SCHEMA §2 StatusKey 18종 전부 apply 유효', () => {
  const keys = ['strength', 'dexterity', 'weak', 'vulnerable', 'frail', 'melt', 'spikes', 'regen', 'stun', 'marked',
    'blessed', 'jinx', 'glitch', 'hex', 'dazed', 'tilt', 'chill', 'hype'];
  for (const status of keys) assert.deepEqual(codes(validateEffect({ op: 'apply', status, n: 1 }, W('P'))), [], status);
});
for (const target of ['self', 'player', 'enemy', 'allEnemies', 'randomEnemy', 'allAllies', 'owner']) {
  test(`DATA_SCHEMA §2 Target "${target}" 은 damage 에서 유효`, () => {
    assert.deepEqual(codes(validateEffect({ op: 'damage', n: 1, target }, W('P'))), []);
  });
}
test('계약 §4.3 UNKNOWN_TARGET: damage target "everyone"', () => {
  assert.ok(codes(validateEffect({ op: 'damage', n: 1, target: 'everyone' }, W('P'))).includes('UNKNOWN_TARGET'));
});
test('DATA_SCHEMA §3.1 flip target 6종 유효', () => {
  for (const target of ['last', 'prev', 'choose', 'allTails', 'allHeads', 'all']) {
    assert.deepEqual(codes(validateEffect({ op: 'flip', target }, W('I'))), [], target);
  }
});
test('DATA_SCHEMA §3.1 retoss target 4종 유효, clone target 2종 유효', () => {
  for (const target of ['last', 'prev', 'choose', 'allTails']) assert.deepEqual(codes(validateEffect({ op: 'retoss', target }, W('I'))), [], target);
  for (const target of ['last', 'prev']) assert.deepEqual(codes(validateEffect({ op: 'clone', target, n: 1 }, W('I'))), [], target);
});
// 열거 인자 위반 → BAD_ENUM (계약 §4.3: target·face·to·select·scope 등 열거 밖)
const BAD_ENUMS = [
  ['flip target random', { op: 'flip', target: 'random' }, 'I'],
  ['retoss target allHeads', { op: 'retoss', target: 'allHeads' }, 'I'],
  ['clone target choose', { op: 'clone', target: 'choose' }, 'I'],
  ['vanishCoin from deck', { op: 'vanishCoin', from: 'deck', n: 1, select: 'random' }, 'I'],
  ['vanishCoin select all', { op: 'vanishCoin', from: 'hand', n: 1, select: 'all' }, 'I'],
  ['discard select all', { op: 'discard', n: 1, select: 'all' }, 'I'],
  ['addCoin to table', { op: 'addCoin', coin: 'BAS_jab', to: 'table' }, 'I'],
  ['upgradeFace face E', { op: 'upgradeFace', scope: 'choose', face: 'E' }, 'R'],
  ['upgradeFace scope all', { op: 'upgradeFace', scope: 'all', face: 'H' }, 'R'],
  ['relic kind legendary', { op: 'relic', kind: 'legendary' }, 'R'],
  ['coinChoice rarity mythic', { op: 'coinChoice', count: 3, rarity: 'mythic' }, 'R'],
  ['transformCoin face E', { op: 'transformCoin', scope: 'choose', face: 'E' }, 'R'],
  ['modifier key superLuck', { op: 'modifier', key: 'superLuck', n: 1 }, 'R'],
];
for (const [name, eff, st] of BAD_ENUMS) {
  test(`계약 §4.3 BAD_ENUM: ${name}`, () => {
    assert.ok(codes(validateEffect(eff, W(st))).includes('BAD_ENUM'));
  });
}
const GOOD_ENUMS = [
  ['relic kind any', { op: 'relic', kind: 'any' }, 'R'],
  ['relic kind boss', { op: 'relic', kind: 'boss' }, 'R'],
  ['upgradeFace face T random', { op: 'upgradeFace', scope: 'random', face: 'T' }, 'R'],
  ['transformCoin face H rarity rare', { op: 'transformCoin', scope: 'choose', rarity: 'rare', face: 'H' }, 'R'],
  ['coinChoice rarity uncommon', { op: 'coinChoice', count: 3, rarity: 'uncommon' }, 'R'],
  ['addCoin to draw', { op: 'addCoin', coin: 'BAS_jab', to: 'draw', n: 2, temp: true }, 'I'],
  ['addCoin to discard', { op: 'addCoin', coin: 'BAS_jab', to: 'discard' }, 'I'],
  ['vanishCoin from self', { op: 'vanishCoin', from: 'self' }, 'I'],
  ['vanishCoin from table choose', { op: 'vanishCoin', from: 'table', n: 1, select: 'choose' }, 'I'],
  ['modifier key tripSafe', { op: 'modifier', key: 'tripSafe', n: 1 }, 'R'],
];
for (const [name, eff, st] of GOOD_ENUMS) {
  test(`DATA_SCHEMA §3.1 유효 인자: ${name}`, () => {
    assert.deepEqual(codes(validateEffect(eff, W(st))), []);
  });
}

// ── scale (DATA_SCHEMA §3.2) ──
const SOURCES = {
  trip: true, luck: true, streak: false, streakAt: false, headsOnTable: false, tailsOnTable: false, edgesOnTable: false,
  tableCount: false, block: true, mojo: true, missingHp: false, strength: false, handSize: false, callsLeft: true,
  'targetStatus:weak': true, stacks: false,
};
for (const [by, consumable] of Object.entries(SOURCES)) {
  test(`DATA_SCHEMA §3.2 scale.by "${by}": 유효, consume:true 는 ${consumable ? '허용' : 'BAD_CONSUME'}`, () => {
    assert.deepEqual(codes(validateEffect({ op: 'damage', n: 1, scale: { by } }, W('P'))), []);
    const errs = codes(validateEffect({ op: 'damage', n: 1, scale: { by, consume: true } }, W('P')));
    if (consumable) assert.deepEqual(errs, []);
    else assert.ok(errs.includes('BAD_CONSUME'), errs.join());
  });
}
test('계약 §4.3 UNKNOWN_SCALE_SRC: scale.by "gold"', () => {
  assert.ok(codes(validateEffect({ op: 'damage', n: 1, scale: { by: 'gold' } }, W('P'))).includes('UNKNOWN_SCALE_SRC'));
});
test('계약 §4.3 UNKNOWN_SCALE_SRC·BAD_CONSUME: timesScale 도 검사', () => {
  assert.ok(codes(validateEffect({ op: 'damage', n: 1, timesScale: { by: 'nope' } }, W('P'))).includes('UNKNOWN_SCALE_SRC'));
  assert.ok(codes(validateEffect({ op: 'damage', n: 1, timesScale: { by: 'streak', consume: true } }, W('P'))).includes('BAD_CONSUME'));
});
test('계약 §4.3 BAD_RANGE: scale.div < 1, div 1 은 유효', () => {
  assert.ok(codes(validateEffect({ op: 'damage', n: 1, scale: { by: 'trip', div: 0 } }, W('P'))).includes('BAD_RANGE'));
  assert.deepEqual(codes(validateEffect({ op: 'damage', n: 1, scale: { by: 'trip', div: 1, mul: 2, min: 1, max: 20 } }, W('P'))), []);
});
test('DATA_SCHEMA §3.1 block·heal·apply 의 scale 유효', () => {
  assert.deepEqual(codes(validateEffect({ op: 'block', n: 3, scale: { by: 'streak' } }, W('P'))), []);
  assert.deepEqual(codes(validateEffect({ op: 'heal', n: 1, scale: { by: 'missingHp', div: 5 } }, W('P'))), []);
  assert.deepEqual(codes(validateEffect({ op: 'apply', status: 'weak', n: 0, scale: { by: 'tailsOnTable' } }, W('P'))), []);
});

// ═════════════════════════ §5.6 validateCond ═════════════════════════
const COND_VARS = [
  'trip', 'luck', 'streak', 'streakAt', 'headsOnTable', 'tailsOnTable', 'edgesOnTable', 'tableCount', 'block', 'mojo',
  'missingHp', 'strength', 'handSize', 'callsLeft', 'stacks', 'targetStatus:weak',
  'hp', 'hpPct', 'turn', 'enemyCount', 'targetHp', 'targetHpPct', 'face', 'called', 'hit', 'pushed', 'calls', 'tripSafe',
  'foresight', 'lastFace', 'gold', 'maxHp', 'pouchSize', 'hasFlag:met_dealer', 'hasRelic:REL_insurance',
  'pairs', 'curses', 'relicCount', 'act', 'dose',
];
for (const v of COND_VARS) {
  test(`DATA_SCHEMA §3.3 validateCond var "${v}" 유효`, () => {
    assert.deepEqual(codes(validateCond({ var: v, op: '>=', value: 1 }, C())), []);
  });
}
const AI_VARS = ['playerTrip', 'playerLuck', 'playerBlock', 'playerHpPct', 'lastTurnBusts', 'lastTurnTosses', 'lastTurnHeads', 'lastTurnTails', 'lastTurnEdges'];
for (const v of AI_VARS) {
  test(`DATA_SCHEMA §3.3 AI 전용 var "${v}": ai:false → UNKNOWN_COND_VAR, ai:true → 유효`, () => {
    assert.ok(codes(validateCond({ var: v, op: '>=', value: 1 }, C())).includes('UNKNOWN_COND_VAR'));
    assert.deepEqual(codes(validateCond({ var: v, op: '>=', value: 1 }, C({ ai: true }))), []);
  });
}
test('계약 §4.3 UNKNOWN_COND_VAR: "wealth"(ai:true 여도)', () => {
  assert.ok(codes(validateCond({ var: 'wealth', op: '>', value: 1 }, C())).includes('UNKNOWN_COND_VAR'));
  assert.ok(codes(validateCond({ var: 'wealth', op: '>', value: 1 }, C({ ai: true }))).includes('UNKNOWN_COND_VAR'));
});
test('DATA_SCHEMA §3.3 비교 연산자 6종 유효', () => {
  for (const op of ['<', '<=', '==', '>=', '>', '!=']) assert.deepEqual(codes(validateCond({ var: 'trip', op, value: 1 }, C())), [], op);
});
test('계약 §4.3 BAD_COND_OP: "=>"·"="', () => {
  assert.ok(codes(validateCond({ var: 'trip', op: '=>', value: 1 }, C())).includes('BAD_COND_OP'));
  assert.ok(codes(validateCond({ var: 'trip', op: '=', value: 1 }, C())).includes('BAD_COND_OP'));
});
const PATTERNS = [['HHT', true], ['E', true], ['HHHHHH', true], ['TTHHEE', true], ['HHX', false], ['', false], ['HHHHHHH', false], ['hh', false]];
for (const [p, ok] of PATTERNS) {
  test(`계약 §4.3 pattern "${p}" → ${ok ? '유효' : 'BAD_PATTERN'} ([HTE]{1,6})`, () => {
    const errs = codes(validateCond({ pattern: p }, C()));
    if (ok) assert.deepEqual(errs, []);
    else assert.ok(errs.includes('BAD_PATTERN'));
  });
}
test('계약 §5.6 validateCond: all/any/not 안까지 재귀', () => {
  assert.ok(codes(validateCond({ all: [{ var: 'trip', op: '>', value: 1 }, { not: { var: 'bogus', op: '>', value: 1 } }] }, C())).includes('UNKNOWN_COND_VAR'));
  assert.ok(codes(validateCond({ any: [{ pattern: 'Z' }] }, C())).includes('BAD_PATTERN'));
  assert.deepEqual(codes(validateCond({ all: [] }, C())), []);
});
test('계약 §4.2 validateCond: file·id 전달', () => {
  const [e] = validateCond({ var: 'nope', op: '>', value: 1 }, C({ file: 'events', id: 'EV_x' }));
  assert.equal(e.file, 'events');
  assert.equal(e.id, 'EV_x');
});

// ═════════════════════════ §5.6 validateTrigger ═════════════════════════
// DATA_SCHEMA §3.4 "소유 가능" 열(v 비전·r 유물·e 적·s 종족)
const OWNERS = {
  combatStart: 'res', turnStart: 'vres', turnEnd: 'vres', tossed: 'vrs', streak: 'vrs', edge: 'vr', call: 'vrs',
  cloned: 'vrs', beforeCashout: 'vrs', afterCashout: 'vrs', beforeBust: 'vrs', afterBust: 'vrs', shuffle: 'r',
  enemyKilled: 'vr', allyKilled: 'e', damageTaken: 'er', death: 'e', playerBust: 'e', playerEdge: 'e', playerCashout: 'e',
  combatEnd: 'r', rest: 'r', pickup: 'r', shop: 'r',
};
for (const [on, allowed] of Object.entries(OWNERS)) {
  test(`DATA_SCHEMA §3.4 validateTrigger on "${on}": 소유 ${allowed} 만, 그 밖 TRIGGER_OWNER`, () => {
    for (const owner of ['v', 'r', 'e', 's']) {
      const errs = codes(validateTrigger({ on, effects: [{ op: 'gold', n: 1 }] }, { owner, file: 'relics', id: 'REL_x', path: 'triggers[0]' }));
      if (allowed.includes(owner)) assert.deepEqual(errs, [], `${on}/${owner}`);
      else assert.ok(errs.includes('TRIGGER_OWNER'), `${on}/${owner}: ${errs}`);
    }
  });
}
const T = (owner = 'r') => ({ owner, file: 'relics', id: 'REL_x', path: 'triggers[0]' });
test('계약 §4.3 UNKNOWN_TRIGGER: on "explode"', () => {
  assert.ok(codes(validateTrigger({ on: 'explode', effects: [] }, T())).includes('UNKNOWN_TRIGGER'));
});
test('DATA_SCHEMA §3.4 filter 키 6종 유효', () => {
  const trg = { on: 'tossed', filter: { face: 'H', pushed: true, called: true, hit: true, min: 3, tag: 'strike' }, effects: [{ op: 'luck', n: 1 }] };
  assert.deepEqual(codes(validateTrigger(trg, T())), []);
});
test('계약 §5.6 filter 키가 표 밖이면 BAD_ENUM', () => {
  assert.ok(codes(validateTrigger({ on: 'tossed', filter: { color: 'red' }, effects: [] }, T())).includes('BAD_ENUM'));
});
test('계약 §5.6 filter face 가 H·T·E 밖이면 BAD_ENUM', () => {
  assert.ok(codes(validateTrigger({ on: 'tossed', filter: { face: 'X' }, effects: [] }, T())).includes('BAD_ENUM'));
});
test('DATA_SCHEMA §3.4·§5 once·oncePerTurn·perTurn 유효', () => {
  for (const extra of [{ once: true }, { once: false }, { oncePerTurn: true }, { perTurn: 2 }]) {
    assert.deepEqual(codes(validateTrigger({ on: 'tossed', effects: [{ op: 'trip', n: -1 }], ...extra }, T('s'))), [], JSON.stringify(extra));
  }
});
test('계약 §4.3 BAD_TYPE: perTurn "two", once "yes"', () => {
  assert.ok(codes(validateTrigger({ on: 'tossed', perTurn: 'two', effects: [] }, T())).includes('BAD_TYPE'));
  assert.ok(codes(validateTrigger({ on: 'tossed', once: 'yes', effects: [] }, T())).includes('BAD_TYPE'));
});
test('계약 §5.6 트리거 효과 stage T: 런 op 는 OP_STAGE, 전투 op 는 허용', () => {
  assert.ok(codes(validateTrigger({ on: 'tossed', effects: [{ op: 'relic', kind: 'common' }] }, T())).includes('OP_STAGE'));
  assert.deepEqual(codes(validateTrigger({ on: 'turnStart', effects: [{ op: 'draw', n: 1 }, { op: 'damage', n: 3, target: 'allEnemies' }, { op: 'block', n: 2 }] }, T())), []);
});
test('계약 §5.6 트리거 효과에 vision 은 불가(VISION_SHAPE)', () => {
  assert.ok(codes(validateTrigger({ on: 'turnStart', effects: [VISION_OK] }, T())).includes('VISION_SHAPE'));
});
test('계약 §5.6 beforeBust → stage X: cancelBust·keepTable 허용', () => {
  assert.deepEqual(codes(validateTrigger({ on: 'beforeBust', once: true, effects: [{ op: 'cancelBust' }] }, T())), []);
  assert.deepEqual(codes(validateTrigger({ on: 'beforeBust', effects: [{ op: 'keepTable' }] }, T())), []);
});
test('계약 §4.3 BUST_OP: afterBust·tossed 트리거의 cancelBust', () => {
  assert.ok(codes(validateTrigger({ on: 'afterBust', effects: [{ op: 'cancelBust' }] }, T())).includes('BUST_OP'));
  assert.ok(codes(validateTrigger({ on: 'tossed', effects: [{ op: 'keepTable' }] }, T())).includes('BUST_OP'));
});
test('계약 §5.6 런 트리거(pickup·rest·shop) → stage R', () => {
  assert.deepEqual(codes(validateTrigger({ on: 'pickup', effects: [{ op: 'relic', kind: 'common' }, { op: 'gold', n: 50 }] }, T())), []);
  assert.deepEqual(codes(validateTrigger({ on: 'rest', effects: [{ op: 'heal', n: 5 }] }, T())), []);
  assert.ok(codes(validateTrigger({ on: 'rest', effects: [{ op: 'draw', n: 1 }] }, T())).includes('OP_STAGE'));
  assert.ok(codes(validateTrigger({ on: 'shop', effects: [{ op: 'damage', n: 1 }] }, T())).includes('OP_STAGE'));
});
test('계약 §5.6 트리거 효과 내부 scale 오류도 보고', () => {
  assert.ok(codes(validateTrigger({ on: 'turnStart', effects: [{ op: 'damage', n: 1, scale: { by: 'nope' } }] }, T())).includes('UNKNOWN_SCALE_SRC'));
});

// ═════════════════════════ 실제 콘텐츠 전부 통과 ═════════════════════════
const HAS = hasRealContent();
const RAW = HAS ? loadRealRaw() : null;
const skip = HAS ? false : 'data/*.json 없음';
const fmt = (bad) => bad.slice(0, 8).map((b) => `${b.id}@${b.path}:${b.code}`).join(' | ');

function collect(list, fn) {
  const bad = [];
  for (const it of list) for (const e of fn(it)) bad.push(e);
  return bad;
}

test('실데이터 coins: 모든 면 instant(I)·payout(P) 효과 — 강화 면 포함 — 오류 없음', { skip }, () => {
  const bad = collect(RAW.coins.coins, (c) => {
    const out = [];
    const faceSets = [['faces', c.faces], ['up', c.up || {}]];
    for (const [root, faces] of faceSets) {
      for (const F of ['H', 'T', 'E']) {
        const fd = faces[F];
        if (!fd || typeof fd !== 'object') continue;
        (fd.instant || []).forEach((eff, k) => out.push(...validateEffect(eff, { stage: 'I', file: 'coins', id: c.id, path: `${root}.${F}.instant[${k}]` })));
        (fd.payout || []).forEach((eff, k) => out.push(...validateEffect(eff, { stage: 'P', file: 'coins', id: c.id, path: `${root}.${F}.payout[${k}]` })));
      }
    }
    return out;
  });
  assert.deepEqual(bad.length, 0, fmt(bad));
});

test('실데이터 enemies·bosses: 행동(B)·트리거(e)·단계 onEnter·until/when(ai) 오류 없음', { skip }, () => {
  const all = [...RAW.enemies.enemies, ...RAW.bosses.bosses];
  const walkAi = (ai, id, path, out) => {
    if (ai.type === 'phased') {
      ai.phases.forEach((ph, k) => {
        if (ph.until) out.push(...validateCond(ph.until, { file: 'enemies', id, path: `${path}.phases[${k}].until`, ai: true }));
        (ph.onEnter || []).forEach((eff, j) => out.push(...validateEffect(eff, { stage: 'B', file: 'enemies', id, path: `${path}.phases[${k}].onEnter[${j}]` })));
        walkAi(ph.ai, id, `${path}.phases[${k}].ai`, out);
      });
    } else if (ai.type === 'reactive') {
      ai.rules.forEach((r, k) => out.push(...validateCond(r.when, { file: 'enemies', id, path: `${path}.rules[${k}].when`, ai: true })));
      walkAi(ai.fallback, id, `${path}.fallback`, out);
    }
  };
  const bad = collect(all, (e) => {
    const out = [];
    for (const [mid, m] of Object.entries(e.moves || {})) {
      m.effects.forEach((eff, k) => out.push(...validateEffect(eff, { stage: 'B', file: 'enemies', id: e.id, path: `moves.${mid}[${k}]` })));
    }
    (e.triggers || []).forEach((t, k) => out.push(...validateTrigger(t, { owner: 'e', file: 'enemies', id: e.id, path: `triggers[${k}]` })));
    walkAi(e.ai, e.id, 'ai', out);
    return out;
  });
  assert.equal(bad.length, 0, fmt(bad));
});

test('실데이터 relics: 트리거(r)·manual(M) 오류 없음', { skip }, () => {
  const bad = collect(RAW.relics.relics, (r) => {
    const out = [];
    (r.triggers || []).forEach((t, k) => out.push(...validateTrigger(t, { owner: 'r', file: 'relics', id: r.id, path: `triggers[${k}]` })));
    ((r.manual && r.manual.effects) || []).forEach((eff, k) => out.push(...validateEffect(eff, { stage: 'M', file: 'relics', id: r.id, path: `manual.effects[${k}]` })));
    return out;
  });
  assert.equal(bad.length, 0, fmt(bad));
});

test('실데이터 species: 트리거(s) 오류 없음', { skip }, () => {
  const bad = collect(RAW.species.species, (s) => (s.triggers || []).flatMap((t, k) => validateTrigger(t, { owner: 's', file: 'species', id: s.id, path: `triggers[${k}]` })));
  assert.equal(bad.length, 0, fmt(bad));
});

test('실데이터 items: effects(ITEM) 오류 없음', { skip }, () => {
  const bad = collect(RAW.items.items, (it) => it.effects.flatMap((eff, k) => validateEffect(eff, { stage: 'ITEM', file: 'items', id: it.id, path: `effects[${k}]` })));
  assert.equal(bad.length, 0, fmt(bad));
});

test('실데이터 events: 선택지 effects·chance(R)·require 오류 없음', { skip }, () => {
  const bad = collect(RAW.events.events, (ev) => {
    const out = [];
    ev.choices.forEach((ch, i) => {
      const at = (p) => ({ stage: 'R', file: 'events', id: ev.id, path: `choices[${i}].${p}` });
      if (ch.require) out.push(...validateCond(ch.require, { file: 'events', id: ev.id, path: `choices[${i}].require` }));
      (ch.effects || []).forEach((eff, k) => out.push(...validateEffect(eff, at(`effects[${k}]`))));
      if (ch.chance) {
        (ch.chance.effects || []).forEach((eff, k) => out.push(...validateEffect(eff, at(`chance.effects[${k}]`))));
        (ch.chance.else || []).forEach((eff, k) => out.push(...validateEffect(eff, at(`chance.else[${k}]`))));
      }
    });
    return out;
  });
  assert.equal(bad.length, 0, fmt(bad));
});
