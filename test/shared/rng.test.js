// rng.js — 계약 §3, RULES §4.3·§6.4·§6.5(E61). 정본 벡터: test/fixtures/rng_vectors.json, shuffle_12345.json.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  fnv1a32, deriveSeed, createStreams, createRng, mulberry32Step, peekValues,
} from '../../src/shared/rng.js';
import { loadFixtureJson, mulberryNext } from '../helpers/index.js';

const V = loadFixtureJson('rng_vectors');
const SH = loadFixtureJson('shuffle_12345');
const STREAM_ORDER = ['map', 'combat', 'toss', 'bust', 'rewards', 'shop', 'events'];

// ---- fnv1a32 / deriveSeed / createStreams ----

test('계약 §3 fnv1a32: 정본 벡터(빈 문자열·ASCII·한글·daily 키)', () => {
  for (const [s, h] of Object.entries(V.fnv)) assert.equal(fnv1a32(s), h, `fnv1a32(${JSON.stringify(s)})`);
});

test('계약 §3 fnv1a32: 반환은 uint32 정수', () => {
  for (const s of ['', 'x', 'tripflip', '🪙코인']) {
    const h = fnv1a32(s);
    assert.ok(Number.isInteger(h) && h >= 0 && h <= 0xffffffff);
  }
});

test('계약 §3 fnv1a32: 코드 포인트 단위(서로게이트 쌍 문자 1개 = 1회 XOR)', () => {
  // 코드 포인트 단위면 '🪙'(U+1FA99) 는 한 번만 섞인다. 같은 식을 손으로: h = ((0x811c9dc5 ^ 0x1fa99) * 0x01000193) mod 2^32
  const expected = Math.imul(0x811c9dc5 ^ 0x1fa99, 0x01000193) >>> 0;
  assert.equal(fnv1a32('🪙'), expected);
});

test('RULES §6.5 deriveSeed: fnv1a32(String(runSeed)+"|"+name) — 정본 스트림 시드', () => {
  for (const [name, seed] of Object.entries(V.streams12345)) {
    assert.equal(deriveSeed(12345, name), seed, name);
    assert.equal(deriveSeed(12345, name), fnv1a32(`12345|${name}`));
  }
});

test('계약 §3 deriveSeed: 정수 시드와 10진 문자열 시드는 같은 결과', () => {
  for (const name of STREAM_ORDER) assert.equal(deriveSeed('12345', name), deriveSeed(12345, name));
});

test('계약 §3 createStreams: 7개 키, 순서 map·combat·toss·bust·rewards·shop·events, cosmetic 없음', () => {
  const s = createStreams(12345);
  assert.deepEqual(Object.keys(s), STREAM_ORDER);
  assert.ok(!('cosmetic' in s));
  assert.deepEqual(s, V.streams12345);
});

test('계약 §3 createStreams: 문자열 시드 "12345" 도 같은 값(정본 streamsString12345)', () => {
  assert.deepEqual(createStreams('12345'), V.streamsString12345);
});

test('RULES §15 E61: createStreams(12345) 의 toss·bust 는 combat 과 다르다', () => {
  const s = createStreams(12345);
  assert.notEqual(s.toss, s.combat);
  assert.notEqual(s.bust, s.combat);
  assert.notEqual(s.toss, s.bust);
});

test('RULES §6.5 createStreams: 7 스트림 시드가 서로 모두 다르다(여러 시드)', () => {
  for (const seed of [0, 1, 2, 12345, 4294967295, '999']) {
    const vals = Object.values(createStreams(seed));
    assert.equal(new Set(vals).size, 7, `seed ${seed}`);
  }
});

test('계약 §0.5 createStreams: JSON 직렬화 가능(uint32 정수만)', () => {
  const s = createStreams(777);
  assert.deepEqual(JSON.parse(JSON.stringify(s)), s);
  for (const v of Object.values(s)) assert.ok(Number.isInteger(v) && v >= 0 && v <= 0xffffffff);
});

// ---- createRng ----

test('계약 §3 createRng: 정수가 아니면 BAD_ARG', () => {
  for (const bad of [1.5, '1', NaN, undefined, null, Infinity, {}]) {
    assert.throws(() => createRng(bad), { code: 'BAD_ARG' }, String(bad));
  }
});

test('계약 §3 createRng: 초기 상태 = seed >>> 0 (getState)', () => {
  assert.equal(createRng(12345).getState(), 12345);
  assert.equal(createRng(-1).getState(), 4294967295);
  assert.equal(createRng(2 ** 32 + 5).getState(), 5);
});

test('계약 §3 next: 정본 벡터 5개와 이후 상태', () => {
  const r = createRng(12345);
  const got = [r.next(), r.next(), r.next(), r.next(), r.next()];
  assert.deepEqual(got, V.next5);
  assert.equal(r.getState(), V.stateAfter5);
});

test('계약 §3 next: 값은 [0,1) (여러 시드 2000회)', () => {
  for (const seed of [0, 1, 7, 12345, 4294967295]) {
    const r = createRng(seed);
    for (let i = 0; i < 400; i++) {
      const v = r.next();
      assert.ok(v >= 0 && v < 1, `seed ${seed} #${i}: ${v}`);
    }
  }
});

test('계약 §0.4 결정론: 같은 시드 두 Rng 는 같은 수열', () => {
  const a = createRng(98765);
  const b = createRng(98765);
  for (let i = 0; i < 50; i++) assert.equal(a.next(), b.next());
});

test('계약 §3 int(12,20): 정본 벡터, 호출당 next 1회', () => {
  const r = createRng(12345);
  const got = [];
  for (let i = 0; i < 5; i++) got.push(r.int(12, 20));
  assert.deepEqual(got, V.int12_20);
  assert.equal(r.getState(), V.stateAfter5, '5회 호출 = next 5회 소비');
});

test('계약 §3 int: min + floor(next×(max−min+1)) — 벡터로 손 계산', () => {
  // next5[0]=0.97972… → int(0,9) = floor(9.797…) = 9; next5[1]=0.30675… → int(-3,3) = -3 + floor(2.147…) = -1
  const r = createRng(12345);
  assert.equal(r.int(0, 9), 9);
  assert.equal(r.int(-3, 3), -1);
});

test('계약 §3 int(5,5): 항상 5, 그래도 next 1회 소비', () => {
  const r = createRng(12345);
  assert.equal(r.int(5, 5), 5);
  assert.equal(r.next(), V.next5[1]);
});

test('계약 §3 int: 비정수 인자·min>max → BAD_ARG', () => {
  const r = createRng(1);
  assert.throws(() => r.int(3, 2), { code: 'BAD_ARG' });
  assert.throws(() => r.int(0.5, 2), { code: 'BAD_ARG' });
  assert.throws(() => r.int(0, 2.5), { code: 'BAD_ARG' });
  assert.throws(() => r.int('0', 2), { code: 'BAD_ARG' });
});

test('계약 §3 int: 양끝 포함 범위 유지(20 시드 × 200회)', () => {
  const seen = new Set();
  for (let seed = 0; seed < 20; seed++) {
    const r = createRng(seed);
    for (let i = 0; i < 200; i++) {
      const v = r.int(-2, 2);
      assert.ok(Number.isInteger(v) && v >= -2 && v <= 2);
      seen.add(v);
    }
  }
  assert.deepEqual([...seen].sort((a, b) => a - b), [-2, -1, 0, 1, 2]);
});

test('RULES §6.4 pct(): floor(next×100) 정본 벡터, 호출당 1회', () => {
  const r = createRng(12345);
  const got = [];
  for (let i = 0; i < 5; i++) got.push(r.pct());
  assert.deepEqual(got, V.pct5);
  assert.equal(r.getState(), V.stateAfter5);
});

test('계약 §3 pick: arr[floor(next×len)] — 벡터로 손 계산, 1회 소비', () => {
  // next5[0]=0.9797 → floor(2.939)=2 → 'c'; next5[1]=0.3067 → floor(1.227)=1 → 'y'
  const r = createRng(12345);
  assert.equal(r.pick(['a', 'b', 'c']), 'c');
  assert.equal(r.pick(['x', 'y', 'z', 'w']), 'y');
  assert.equal(r.next(), V.next5[2]);
});

test('계약 §3 pick: 빈 배열 → EMPTY', () => {
  assert.throws(() => createRng(1).pick([]), { code: 'EMPTY' });
});

test('RULES §4.3 shuffle: 정본 벡터 — 같은 Rng 로 두 번 연속, 이후 상태', () => {
  const r = createRng(12345);
  assert.deepEqual(r.shuffle(SH.input), SH.first);
  assert.deepEqual(r.shuffle(SH.input), SH.second);
  assert.equal(r.getState(), SH.stateAfter);
});

test('RULES §4.3 shuffle: 입력 불변, 새 배열 반환, 같은 원소', () => {
  const r = createRng(5);
  const input = ['a', 'b', 'c', 'd', 'e'];
  const copy = input.slice();
  const out = r.shuffle(input);
  assert.deepEqual(input, copy);
  assert.notEqual(out, input);
  assert.deepEqual(out.slice().sort(), copy.slice().sort());
});

test('계약 §3 shuffle: next 소비 max(0, n−1) 회', () => {
  for (const n of [0, 1, 2, 7]) {
    const r = createRng(12345);
    r.shuffle(Array.from({ length: n }, (_, i) => i));
    const consumed = Math.max(0, n - 1);
    const ref = createRng(12345);
    for (let i = 0; i < consumed; i++) ref.next();
    assert.equal(r.getState(), ref.getState(), `n=${n}`);
  }
});

test('RULES §4.3 shuffle: Fisher–Yates i=n−1…1, j=floor(next×(i+1)) — 길이 3 손 계산', () => {
  // i=2: j=floor(0.9797×3)=2 → 그대로 [a,b,c]; i=1: j=floor(0.3067×2)=0 → swap(1,0) → [b,a,c]
  assert.deepEqual(createRng(12345).shuffle(['a', 'b', 'c']), ['b', 'a', 'c']);
});

test('계약 §3 chance(p): next() < p, 1회 소비', () => {
  // next5[0]=0.97972…
  assert.equal(createRng(12345).chance(0.98), true);
  assert.equal(createRng(12345).chance(0.97), false);
  const r = createRng(12345);
  r.chance(0.5);
  assert.equal(r.next(), V.next5[1]);
});

test('계약 §3 weighted: 누적합이 처음 r 을 초과하는 인덱스(음수는 0 취급)', () => {
  // r = 0.97972×4 = 3.919 → 누적 1,2,3,4 → 3
  assert.equal(createRng(12345).weighted([1, 1, 1, 1]), 3);
  // total = 0+5+0+5 = 10, r = 9.797 → 누적 0,5,5,10 → 3
  assert.equal(createRng(12345).weighted([0, 5, -3, 5]), 3);
  // r = 0.97972×100 = 97.97 → 누적 62, 93, 100 → 2
  assert.equal(createRng(12345).weighted([62, 31, 7]), 2);
  // 두 번째 값 0.30675×100 = 30.67 → 0
  const r = createRng(12345);
  r.next();
  assert.equal(r.weighted([62, 31, 7]), 0);
});

test('계약 §3 weighted: 가중치 0 인 인덱스는 절대 나오지 않는다(20 시드)', () => {
  for (let seed = 0; seed < 20; seed++) {
    const r = createRng(seed);
    for (let i = 0; i < 50; i++) assert.notEqual(r.weighted([3, 0, 2]), 1);
  }
});

test('계약 §3 weighted: 합 0(전부 0·음수) → EMPTY', () => {
  assert.throws(() => createRng(1).weighted([0, 0]), { code: 'EMPTY' });
  assert.throws(() => createRng(1).weighted([-1, -5]), { code: 'EMPTY' });
  assert.throws(() => createRng(1).weighted([]), { code: 'EMPTY' });
});

test('계약 §3 weighted: 1회 소비', () => {
  const r = createRng(12345);
  r.weighted([1, 2, 3]);
  assert.equal(r.next(), V.next5[1]);
});

test('계약 §3 getState/setState: 저장한 상태에서 같은 수열을 이어간다', () => {
  const r = createRng(12345);
  for (let i = 0; i < 5; i++) r.next();
  const s = r.getState();
  const a = [r.next(), r.next()];
  const r2 = createRng(1);
  r2.setState(s);
  assert.deepEqual([r2.next(), r2.next()], a);
  r.setState(V.stateAfter5);
  assert.equal(r.getState(), V.stateAfter5);
});

// ---- mulberry32Step / peekValues ----

test('계약 §3 mulberry32Step: 순수 1스텝 — 연쇄하면 next5·stateAfter5', () => {
  let state = 12345;
  const vals = [];
  for (let i = 0; i < 5; i++) {
    const r = mulberry32Step(state);
    vals.push(r.value);
    state = r.state;
  }
  assert.deepEqual(vals, V.next5);
  assert.equal(state, V.stateAfter5);
});

test('계약 §3 mulberry32Step: 같은 입력 → 같은 출력(상태 없음), 헬퍼 독립 구현과 일치', () => {
  assert.deepEqual(mulberry32Step(424242), mulberry32Step(424242));
  for (const s of [0, 1, 99, 4294967295]) assert.deepEqual(mulberry32Step(s), mulberryNext(s));
});

test('계약 §3 peekValues(state, n): next() n 개 미리 계산(순수)', () => {
  assert.deepEqual(peekValues(12345, 5), V.next5);
  assert.deepEqual(peekValues(12345, 0), []);
  assert.deepEqual(peekValues(12345, 2), V.next5.slice(0, 2));
});

test('계약 §3 peekValues: Rng 를 진행하지 않고 다음 값과 일치', () => {
  const r = createRng(12345);
  r.next();
  const peek = peekValues(r.getState(), 3);
  assert.equal(r.getState(), mulberry32Step(12345).state, 'peek 후 상태 불변');
  assert.deepEqual([r.next(), r.next(), r.next()], peek);
});
