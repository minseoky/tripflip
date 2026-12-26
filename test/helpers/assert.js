// 공용 단언 헬퍼 (계약서 §19). src 에 의존하지 않는다.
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

// 상태 해시(RULES E60 비교용): 키 정렬 직렬화의 fnv1a32, 8자리 16진.
export function hashState(value) {
  return fnv1a32(stableStringify(value)).toString(16).padStart(8, '0');
}

// fn(i) 를 runs 번 호출해 결과가 모두 깊은 비교로 같은지 단언하고 첫 결과를 반환한다(async 지원).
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

// 거부 응답 단언(계약 §0.3): 같은 참조 + 첫 이벤트 rejected/BAD_ACTION (+reason).
// res 는 battle 의 {state, events} 또는 run 의 {run, events}.
export function assertRejected(res, prev, reason) {
  const next = 'state' in res ? res.state : res.run;
  assert.ok(next === prev, '거부된 행동은 입력과 같은 참조를 반환해야 한다');
  assert.ok(Array.isArray(res.events) && res.events.length >= 1, '거부 이벤트가 없다');
  const ev = res.events[0];
  assert.equal(ev.t, 'rejected');
  assert.equal(ev.code, 'BAD_ACTION');
  if (reason !== undefined) assert.equal(ev.reason, reason);
  return ev;
}

export function eventsOf(events, t) {
  return events.filter((e) => e.t === t);
}

export function eventTypes(events) {
  return events.map((e) => e.t);
}

export function firstEvent(events, t) {
  return events.find((e) => e.t === t);
}

// RULES §5 범위(constants.STATUS_RANGE 사본 — 헬퍼는 src 를 정적 import 하지 않는다)
const STATUS_RANGE = {
  strength: [-99, 99], dexterity: [-99, 99], weak: [0, 99], vulnerable: [0, 99], frail: [0, 99], melt: [0, 99],
  spikes: [0, 99], regen: [0, 99], stun: [0, 1], marked: [0, 99], blessed: [0, 12], jinx: [0, 12], glitch: [0, 9],
  hex: [0, 9], dazed: [0, 5], tilt: [0, 4], chill: [0, 9], hype: [0, 9],
};

function checkStatuses(errs, who, statuses) {
  if (!statuses || typeof statuses !== 'object') return errs.push(`${who}.statuses 가 객체가 아니다`);
  for (const [k, v] of Object.entries(statuses)) {
    const r = STATUS_RANGE[k];
    if (!r) errs.push(`${who}: 알 수 없는 상태 ${k}`);
    else if (!Number.isInteger(v) || v < r[0] || v > r[1]) errs.push(`${who}: 상태 ${k}=${v} 범위 밖`);
    if (v === 0) errs.push(`${who}: 값 0 인 상태 키 ${k}`);
  }
  return undefined;
}

// 계약 §8.15 불변 조건 1~5 를 계약 필드만으로 검사한다. 위반 메시지 배열(빈 배열 = 통과).
// pouchInsts 를 주면 주머니 inst 가 정확히 한 번씩 있는지도 본다.
export function checkBattleInvariants(state, { pouchInsts = null } = {}) {
  const errs = [];
  const piles = ['hand', 'drawPile', 'discardPile', 'vanishPile', 'table'];
  const seen = new Map();
  for (const p of piles) {
    if (!Array.isArray(state[p])) {
      errs.push(`${p} 가 배열이 아니다`);
      continue;
    }
    for (const c of state[p]) {
      if (seen.has(c.inst)) errs.push(`inst ${c.inst} 가 ${seen.get(c.inst)} 와 ${p} 에 중복`);
      seen.set(c.inst, p);
    }
  }
  if (pouchInsts) {
    for (const inst of pouchInsts) if (!seen.has(inst)) errs.push(`주머니 inst ${inst} 가 어느 더미에도 없다`);
    for (const inst of seen.keys()) {
      if (!pouchInsts.includes(inst) && !/^t\d+$/.test(inst)) errs.push(`출처 불명 inst ${inst}`);
    }
  }
  const m = state.modifiers || {};
  const pl = state.player || {};
  if (state.hand && state.hand.length > 10 + (m.handMax || 0)) errs.push(`손 ${state.hand.length}장 > 상한`);
  if (state.table && state.table.length > 10 + (m.tableMax || 0)) errs.push(`테이블 ${state.table.length}장 > 상한`);
  const intIn = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
  if (!intIn(pl.trip, 0, 12)) errs.push(`trip ${pl.trip} 범위 밖`);
  if (!intIn(pl.luck, -60, 60)) errs.push(`luck ${pl.luck} 범위 밖`);
  if (!intIn(pl.hp, 0, pl.maxHp)) errs.push(`hp ${pl.hp} 범위 밖(maxHp ${pl.maxHp})`);
  for (const k of ['block', 'mojo', 'callsLeft', 'foresight']) {
    if (!Number.isInteger(pl[k]) || pl[k] < 0) errs.push(`player.${k}=${pl[k]} 음수 또는 비정수`);
  }
  checkStatuses(errs, 'player', pl.statuses);
  const alive = (state.enemies || []).filter((e) => e.alive);
  if (alive.length > 3) errs.push(`생존 적 ${alive.length} > 3`);
  const slots = new Set(alive.map((e) => e.slot));
  if (slots.size !== alive.length) errs.push('생존 적 slot 중복');
  for (const e of state.enemies || []) {
    if (!intIn(e.hp, 0, e.maxHp)) errs.push(`${e.instId}: hp ${e.hp} 범위 밖`);
    if (!Number.isInteger(e.block) || e.block < 0) errs.push(`${e.instId}: block 음수`);
    checkStatuses(errs, e.instId, e.statuses);
  }
  const over = state.phase === 'over';
  if (over !== (state.outcome !== null)) errs.push(`phase(${state.phase}) 와 outcome(${state.outcome}) 불일치`);
  if (over !== (state.result !== null && state.result !== undefined)) errs.push('phase over 와 result 불일치');
  if (state.pending === null && Array.isArray(state.queue) && state.queue.length > 0) errs.push('pending 이 null 인데 queue 가 비어 있지 않다');
  return errs;
}
