// score.js — 계약 §15, RULES §13.5, RULES §15 E67.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeScore } from '../../src/shared/score.js';
import { DEFAULT_CONSTANTS } from '../../src/shared/constants.js';
import { assertNotMutated, assertJsonRoundTrip } from '../helpers/index.js';

const ZERO_PARTS = { kills: 0, elites: 0, bosses: 0, floors: 0, hp: 0, gold: 0, edges: 0, streak: 0, time: 0 };

test('RULES §15 E67: kills10·hp50·gold100·victory·timeSec1800·dose2 → base 340, total 408', () => {
  const s = computeScore({ kills: 10, hp: 50, gold: 100, victory: true, timeSec: 1800, dose: 2 });
  assert.deepEqual(s.parts, { ...ZERO_PARTS, kills: 100, hp: 100, gold: 50, time: 90 });
  assert.equal(s.base, 340);
  assert.equal(s.mult, 12);
  assert.equal(s.total, 408);
});

test('계약 §15: 반환 모양 { total, base, mult, parts(9키) }', () => {
  const s = computeScore({});
  assert.deepEqual(Object.keys(s).sort(), ['base', 'mult', 'parts', 'total']);
  assert.deepEqual(Object.keys(s.parts).sort(), Object.keys(ZERO_PARTS).sort());
});

test('계약 §15: 인자 전부 생략 → 0점, mult 10', () => {
  assert.deepEqual(computeScore({}), { total: 0, base: 0, mult: 10, parts: ZERO_PARTS });
});

test('RULES §13.5: 항목별 계수(kills×10, elites×50, bosses×200, floors×5, hp×2, edges×25, maxStreak×15)', () => {
  const cases = [
    [{ kills: 3 }, 'kills', 30],
    [{ elites: 2 }, 'elites', 100],
    [{ bosses: 3 }, 'bosses', 600],
    [{ floors: 7 }, 'floors', 35],
    [{ hp: 13 }, 'hp', 26],
    [{ edges: 4 }, 'edges', 100],
    [{ maxStreak: 6 }, 'streak', 90],
  ];
  for (const [input, key, v] of cases) {
    const s = computeScore(input);
    assert.equal(s.parts[key], v, key);
    assert.equal(s.base, v);
    assert.equal(s.total, v, 'dose 0 → 배수 10/10');
  }
});

test('RULES §13.5: gold 는 floor(gold/2)', () => {
  assert.equal(computeScore({ gold: 5 }).parts.gold, 2);
  assert.equal(computeScore({ gold: 1 }).parts.gold, 0);
  assert.equal(computeScore({ gold: 133 }).parts.gold, 66);
});

test('RULES §13.5: 시간 점수 — 패배면 0(timeSec 0 이어도)', () => {
  assert.equal(computeScore({ victory: false, timeSec: 0 }).parts.time, 0);
});

test('RULES §13.5: 시간 점수 — 승리 floor(max(0, 2700−timeSec)/10) 경계', () => {
  assert.equal(computeScore({ victory: true, timeSec: 0 }).parts.time, 270);
  assert.equal(computeScore({ victory: true, timeSec: 2689 }).parts.time, 1); // floor(11/10)
  assert.equal(computeScore({ victory: true, timeSec: 2691 }).parts.time, 0); // floor(9/10)
  assert.equal(computeScore({ victory: true, timeSec: 2700 }).parts.time, 0);
  assert.equal(computeScore({ victory: true, timeSec: 9999 }).parts.time, 0); // max(0, ·)
});

test('RULES §13.5: 도즈 배수 mult = 10 + dose, total = floor(base×mult/10)', () => {
  assert.equal(computeScore({ dose: 10 }).mult, 20);
  // base 15 (kills 1 + floors 1), dose 3 → floor(15×13/10) = floor(19.5) = 19
  const s = computeScore({ kills: 1, floors: 1, dose: 3 });
  assert.equal(s.base, 15);
  assert.equal(s.total, 19);
  // base 5, dose 1 → floor(5.5) = 5
  assert.equal(computeScore({ floors: 1, dose: 1 }).total, 5);
});

test('RULES §13.5: 승리 런 전체 예(계약 §11.8 요약 수치) → 2521', () => {
  // parts: 400+350+800+165+80+66+75+75+90 = 2101 → floor(2101×12/10) = floor(2521.2) = 2521
  const s = computeScore({
    kills: 40, elites: 7, bosses: 4, floors: 33, hp: 40, gold: 133, edges: 3, maxStreak: 5, victory: true, timeSec: 1800, dose: 2,
  });
  assert.equal(s.base, 2101);
  assert.equal(s.total, 2521);
});

test('계약 §15: 음수 인자 → BAD_ARG', () => {
  for (const k of ['kills', 'elites', 'bosses', 'floors', 'hp', 'gold', 'edges', 'maxStreak', 'timeSec']) {
    assert.throws(() => computeScore({ [k]: -1 }), { code: 'BAD_ARG' }, k);
  }
});

test('계약 §15: 비정수 인자 → BAD_ARG', () => {
  assert.throws(() => computeScore({ hp: 1.5 }), { code: 'BAD_ARG' });
  assert.throws(() => computeScore({ kills: '3' }), { code: 'BAD_ARG' });
  assert.throws(() => computeScore({ gold: NaN }), { code: 'BAD_ARG' });
});

test('계약 §15: dose ∉ [0,10] 또는 비정수 → BAD_ARG', () => {
  assert.throws(() => computeScore({ dose: 11 }), { code: 'BAD_ARG' });
  assert.throws(() => computeScore({ dose: -1 }), { code: 'BAD_ARG' });
  assert.throws(() => computeScore({ dose: 1.5 }), { code: 'BAD_ARG' });
  assert.doesNotThrow(() => computeScore({ dose: 0 }));
  assert.doesNotThrow(() => computeScore({ dose: 10 }));
});

test('계약 §15: K(상수) 를 넘기면 SCORE 계수를 따른다', () => {
  const K = { ...DEFAULT_CONSTANTS, SCORE: { ...DEFAULT_CONSTANTS.SCORE, kill: 20 } };
  assert.equal(computeScore({ kills: 2 }, K).parts.kills, 40);
  assert.equal(computeScore({ kills: 2 }, DEFAULT_CONSTANTS).parts.kills, 20);
});

test('계약 §0.5: 입력 불변, 결과는 JSON 직렬화 가능한 정수만', () => {
  const input = { kills: 10, hp: 50, gold: 100, victory: true, timeSec: 1800, dose: 2 };
  const s = assertNotMutated(input, (i) => computeScore(i));
  assertJsonRoundTrip(s);
  for (const v of [s.total, s.base, s.mult, ...Object.values(s.parts)]) assert.ok(Number.isInteger(v));
});

test('계약 §15: total 은 base 이상이고 도즈에 대해 단조 증가', () => {
  const input = { kills: 7, elites: 1, floors: 9, hp: 33, gold: 77, edges: 1, maxStreak: 3 };
  let prev = -1;
  for (let dose = 0; dose <= 10; dose++) {
    const s = computeScore({ ...input, dose });
    assert.ok(s.total >= s.base);
    assert.ok(s.total >= prev);
    prev = s.total;
  }
});
