// 공용 단언 헬퍼 (계약서 §17). src 에 의존하지 않는다.
import assert from 'node:assert/strict';

// 키를 정렬해 직렬화한다. undefined 값의 키는 생략(JSON 과 같음).
export function stableStringify(value) {
  return JSON.stringify(sortDeep(value));
}

function sortDeep(v) {
  if (Array.isArray(v)) return v.map(sortDeep);
  if (v && typeof v === 'object') {
    const out = {};
    for (const k of Object.keys(v).sort()) {
      if (v[k] !== undefined) out[k] = sortDeep(v[k]);
    }
    return out;
  }
  return v;
}

function fnv1a32(s) {
  let h = 0x811c9dc5;
  for (const ch of s) {
    h ^= ch.codePointAt(0);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

// 상태 해시(RULES E28 비교용): 키 정렬 직렬화의 fnv1a32, 8자리 16진.
export function hashState(value) {
  return fnv1a32(stableStringify(value)).toString(16).padStart(8, '0');
}

// fn(i) 를 runs 번 호출해 결과가 모두 깊은 비교로 같은지 단언하고 첫 결과를 반환한다.
// fn 이 Promise 를 반환하면 이 함수도 Promise 를 반환한다.
export function assertDeterministic(fn, { runs = 2, label = 'assertDeterministic' } = {}) {
  if (runs < 2) throw new Error('runs 는 2 이상이어야 한다');
  const first = fn(0);
  if (first && typeof first.then === 'function') {
    return (async () => {
      const base = await first;
      for (let i = 1; i < runs; i++) {
        assert.deepStrictEqual(await fn(i), base, `${label}: ${i}번째 실행 결과가 다르다`);
      }
      return base;
    })();
  }
  for (let i = 1; i < runs; i++) {
    assert.deepStrictEqual(fn(i), first, `${label}: ${i}번째 실행 결과가 다르다`);
  }
  return first;
}

// fn(input) 이 input 을 변경하지 않는지 단언하고 fn 의 결과를 반환한다.
export function assertNotMutated(input, fn, label = 'assertNotMutated') {
  const before = structuredClone(input);
  const result = fn(input);
  if (result && typeof result.then === 'function') {
    return result.then((r) => {
      assert.deepStrictEqual(input, before, `${label}: 입력이 변경되었다`);
      return r;
    });
  }
  assert.deepStrictEqual(input, before, `${label}: 입력이 변경되었다`);
  return result;
}

// JSON 왕복 후에도 깊은 비교로 같은지(함수·Map·undefined·NaN 없음) 단언한다.
export function assertJsonRoundTrip(value, label = 'assertJsonRoundTrip') {
  const back = JSON.parse(JSON.stringify(value));
  assert.deepStrictEqual(back, value, `${label}: JSON 직렬화 불가한 값이 있다`);
  return back;
}

export function eventsOf(events, t) {
  return events.filter((e) => e.t === t);
}

export function eventTypes(events) {
  return events.map((e) => e.t);
}
