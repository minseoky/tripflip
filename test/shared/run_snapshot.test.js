// run.js 스냅샷(이어하기) — 계약서 §11.1 serializeRun/restoreRun/validateRunSnapshot, RULES §14·E60, 계약 §0.3·§0.5·§20 #45.
// 핵심 성질: 저장 → 복원 → 같은 입력 시퀀스 = 연속 실행과 같은 상태(해시)·같은 이벤트. 전투 중 스냅샷 포함.
// 전투는 legalRunActions 기반 단순 정책(트립 3 미만이면 콜 없이 토스, 아니면 정산)으로 진행한다.
import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import {
  fixtureContent, makeRunOptions, hashState, assertNotMutated, assertRejected,
} from '../helpers/index.js';
import {
  createRun, dispatchRun, legalRunActions, serializeRun, restoreRun, validateRunSnapshot,
} from '../../src/shared/run.js';
import { MAX_SAVE_BYTES } from '../../src/shared/constants.js';

let plain;
let plain2; // 같은 raw 로 따로 만든 콘텐츠(콘텐츠 객체 동일성에 기대지 않는지)
let easy;

function tuneEnemies(raw, hp, dmg) {
  for (const e of [...raw.enemies.enemies, ...raw.bosses.bosses]) {
    e.hp = hp;
    for (const mv of Object.values(e.moves)) for (const ef of mv.effects) if (ef.op === 'damage') ef.n = dmg;
  }
}

before(async () => {
  plain = await fixtureContent();
  plain2 = await fixtureContent();
  easy = await fixtureContent((raw) => tuneEnemies(raw, 1, 1));
});

const newRun = (c, o = {}) => createRun(c, makeRunOptions(o)).run;
const roundTrip = (c, run) => restoreRun(c, serializeRun(run));

function step(c, run, action) {
  const res = dispatchRun(c, run, action);
  const ev = res.events[0];
  if (ev && ev.t === 'rejected') assert.fail(`${JSON.stringify(action)} 거부: ${ev.reason} / ${ev.detail}`);
  return res;
}

function patch(run, fn) {
  const r = structuredClone(run);
  fn(r);
  return r;
}

function enter(c, run, fields) {
  const r = patch(run, (x) => Object.assign(x.map.nodes.find((n) => n.id === 'r1c0'), { encounter: null, event: null }, fields));
  return step(c, r, { type: 'selectNode', node: 'r1c0' }).run;
}

function policy(c, run) {
  const legal = legalRunActions(c, run);
  const by = (t) => legal.filter((a) => a.type === t);
  if (run.screen === 'battle') {
    const acts = legal.filter((a) => a.type === 'battle').map((a) => a.action);
    const choose = acts.find((a) => a.type === 'choose');
    if (choose) return { type: 'battle', action: choose };
    const toss = run.battle.player.trip < 3 ? acts.find((a) => a.type === 'toss' && !a.call) : null;
    return { type: 'battle', action: toss ?? acts.find((a) => a.type === 'cashout') ?? acts[0] };
  }
  if (run.pending) return by('choose')[0];
  switch (run.screen) {
    case 'map': return by('selectNode')[0];
    case 'reward': return by('takeRelic')[0] ?? by('takeCoin')[0] ?? by('takeItem')[0] ?? by('proceed')[0];
    case 'rest': return by('restHeal')[0];
    case 'shop': return by('leaveShop')[0];
    case 'event': return run.event.result === null ? by('eventChoice').at(-1) : by('proceed')[0];
    default: return legal[0];
  }
}

// 정책으로 n 행동(또는 종료까지) 진행. 행동·이벤트 로그와 최종 런.
function play(c, run, n = Infinity) {
  let cur = run;
  const log = [];
  for (let i = 0; i < n && cur.screen !== 'over'; i++) {
    const action = policy(c, cur);
    assert.ok(action, `화면 ${cur.screen} 에서 행동 없음`);
    const res = step(c, cur, action);
    log.push({ action, events: res.events, battleEvents: res.battleEvents });
    cur = res.run;
    if (i > 20000) assert.fail('무한 루프');
  }
  return { run: cur, log };
}

// 연속 실행과 "복원 후 실행" 을 비교한다.
function assertResumeSame(c, run, n, label) {
  const a = play(c, run, n);
  const b = play(c, roundTrip(c, run), n);
  assert.equal(hashState(b.run), hashState(a.run), `${label}: 상태 해시`);
  assert.deepEqual(b.run, a.run, `${label}: 상태`);
  assert.deepEqual(b.log, a.log, `${label}: 이벤트`);
  return a;
}

// ---------------------------------------------------------------- 직렬화 기본

test('계약 §11.1 serializeRun: 문자열을 반환하고 JSON.parse 결과는 런과 깊은 비교로 같다', () => {
  const run = newRun(plain);
  const s = serializeRun(run);
  assert.equal(typeof s, 'string');
  assert.deepEqual(JSON.parse(s), run);
});

test('계약 §11.1 restoreRun: 문자열·객체 둘 다 받아 원래 런과 같은 상태(해시 동일)', () => {
  const run = newRun(plain);
  const fromStr = restoreRun(plain, serializeRun(run));
  const fromObj = restoreRun(plain, JSON.parse(serializeRun(run)));
  assert.deepEqual(fromStr, run);
  assert.deepEqual(fromObj, run);
  assert.equal(hashState(fromStr), hashState(run));
});

test('계약 §0.5: restoreRun 은 입력 객체를 변경하지 않는다', () => {
  const data = JSON.parse(serializeRun(newRun(plain)));
  assertNotMutated(data, (d) => restoreRun(plain, d));
});

test('계약 §0.5: serializeRun 은 런을 변경하지 않는다', () => {
  const run = enter(plain, newRun(plain), { type: 'combat', encounter: ['EN_slime_slot'] });
  assertNotMutated(run, (r) => serializeRun(r));
});

test('계약 §11.1: 복원본을 다시 직렬화·복원해도 같은 상태(고정점)', () => {
  const run = enter(plain, newRun(plain), { type: 'combat', encounter: ['EN_slime_slot', 'EN_drip_bat'] });
  const once = roundTrip(plain, run);
  const twice = roundTrip(plain, once);
  assert.deepEqual(twice, once);
  assert.equal(hashState(twice), hashState(run));
});

test('계약 §11.1: 같은 raw 로 따로 만든 콘텐츠로 복원해도 같은 상태·같은 이어하기', () => {
  const run = enter(plain, newRun(plain), { type: 'combat', encounter: ['EN_slime_slot'] });
  const r2 = restoreRun(plain2, serializeRun(run));
  assert.deepEqual(r2, run);
  const a = play(plain, run, 12);
  const b = play(plain2, r2, 12);
  assert.deepEqual(b.run, a.run);
  assert.deepEqual(b.log, a.log);
});

// ---------------------------------------------------------------- 이어하기 = 연속 실행(RULES §14, E60)

test('RULES E60: 맵 화면 스냅샷 → 복원 → 같은 입력 25회 = 연속 실행(해시·이벤트 동일)', () => {
  assertResumeSame(easy, newRun(easy), 25, 'map');
});

test('RULES §14 / E60: 전투 시작 직후(selectNode 직후) 스냅샷 → 전투 끝까지 동일', () => {
  const run = enter(plain, newRun(plain), { type: 'combat', encounter: ['EN_slime_slot', 'EN_drip_bat'] });
  assert.equal(run.screen, 'battle');
  const a = assertResumeSame(plain, run, 400, 'battle start');
  assert.notEqual(a.run.screen, 'battle');
});

test('RULES §14: 전투 행동(토스) 직후 스냅샷 — 전투 중 상태로 이어해도 동일', () => {
  let run = enter(plain, newRun(plain), { type: 'combat', encounter: ['EN_slime_slot', 'EN_drip_bat'] });
  run = play(plain, run, 1).run;
  assert.equal(run.screen, 'battle');
  assert.equal(run.battle.table.length, 1, '토스 1회 후 테이블 1장');
  assertResumeSame(plain, run, 400, 'after toss');
});

test('RULES §14: 전투의 여러 시점(행동 1~12회 후)마다 스냅샷 → 남은 전투 동일', () => {
  const start = enter(plain, newRun(plain, { seed: 777 }), { type: 'combat', encounter: ['EN_slime_slot', 'EN_drip_bat'] });
  let cur = start;
  for (let k = 0; k < 12 && cur.screen === 'battle'; k++) {
    assertResumeSame(plain, cur, 60, `행동 ${k}회 후`);
    cur = play(plain, cur, 1).run;
  }
});

test('RULES §14: 적 턴 이후(정산 → 다음 턴) 스냅샷도 동일 — turn ≥ 2 인 전투 상태', () => {
  let run = enter(plain, newRun(plain, { seed: 4 }), { type: 'combat', encounter: ['EN_slime_slot'] });
  run = step(plain, run, { type: 'battle', action: { type: 'cashout' } }).run; // 빈 정산 → 적 턴 → 2턴
  assert.equal(run.screen, 'battle');
  assert.equal(run.battle.turn, 2);
  assertResumeSame(plain, run, 400, 'turn 2');
});

test('계약 §11.2·§20 #6: 전투 중 복원본의 run.rng.{toss,bust,combat} = battle.rng', () => {
  let run = enter(plain, newRun(plain), { type: 'combat', encounter: ['EN_slime_slot'] });
  run = play(plain, run, 2).run;
  const r = roundTrip(plain, run);
  for (const s of ['toss', 'bust', 'combat']) assert.equal(r.rng[s], r.battle.rng[s], s);
  assert.deepEqual(r.rng, run.rng);
});

test('RULES §14: 보상 화면 스냅샷 → 보상 선택·이후 진행 동일', () => {
  let run = enter(easy, newRun(easy), { type: 'combat', encounter: ['EN_slime_slot'] });
  while (run.screen === 'battle') run = play(easy, run, 1).run;
  assert.equal(run.screen, 'reward');
  assertResumeSame(easy, run, 15, 'reward');
});

test('RULES §14: 상점 화면 스냅샷(재고 포함) → 구매·리포지 결과 동일', () => {
  const run = patch(enter(easy, newRun(easy), { type: 'shop' }), (r) => {
    r.gold = 400;
  });
  const r2 = roundTrip(easy, run);
  assert.deepEqual(r2.shop, run.shop);
  const seq = [{ type: 'buyCoin', index: 0 }, { type: 'buyReforge', inst: 'k2', face: 'T' }, { type: 'buyRemove', inst: 'k3' },
    { type: 'leaveShop' }];
  let a = run;
  let b = r2;
  for (const act of seq) {
    const ra = step(easy, a, act);
    const rb = step(easy, b, act);
    assert.deepEqual(rb.events, ra.events, JSON.stringify(act));
    a = ra.run;
    b = rb.run;
  }
  assert.equal(hashState(b), hashState(a));
});

test('RULES §14: 휴식 화면 스냅샷 → 강화 결과 동일', () => {
  const run = enter(easy, newRun(easy), { type: 'rest' });
  const a = step(easy, run, { type: 'restUpgrade', inst: 'k7', face: 'H' });
  const b = step(easy, roundTrip(easy, run), { type: 'restUpgrade', inst: 'k7', face: 'H' });
  assert.deepEqual(b.run, a.run);
  assert.deepEqual(b.events, a.events);
});

test('RULES §14: 이벤트 화면 스냅샷 → 확률 선택(rng.events) 결과 동일', () => {
  for (const seed of [1, 2, 3]) {
    const run = enter(easy, newRun(easy, { seed }), { type: 'event', event: 'EV_street_flipper' });
    const a = step(easy, run, { type: 'eventChoice', index: 0 });
    const b = step(easy, roundTrip(easy, run), { type: 'eventChoice', index: 0 });
    assert.deepEqual(b.run, a.run, `seed ${seed}`);
    assert.deepEqual(b.events, a.events);
  }
});

test('계약 §11.9: 런 pending(itemReplace) 중 스냅샷 → 복원 후 같은 choose 결과', () => {
  let run = enter(easy, newRun(easy), { type: 'combat', encounter: ['EN_slime_slot'] });
  while (run.screen === 'battle') run = play(easy, run, 1).run;
  run = patch(run, (r) => {
    r.reward.item = 'ITM_mirror_candy';
    r.reward.taken.item = false;
    r.items = ['ITM_trip_candy', 'ITM_trip_candy', 'ITM_trip_candy'];
  });
  run = step(easy, run, { type: 'takeItem' }).run;
  assert.equal(run.pending.kind, 'itemReplace');
  const r2 = roundTrip(easy, run);
  assert.deepEqual(r2.pending, run.pending);
  const a = step(easy, run, { type: 'choose', slot: 2 });
  const b = step(easy, r2, { type: 'choose', slot: 2 });
  assert.deepEqual(b.run, a.run);
});

test('RULES §14: 종료(over) 런도 직렬화·복원 가능', () => {
  const over = step(easy, newRun(easy), { type: 'abandon' }).run;
  assert.deepEqual(roundTrip(easy, over), over);
  assert.equal(validateRunSnapshot(easy, serializeRun(over)).ok, true);
});

// ---------------------------------------------------------------- 런 전체

test('RULES §14 / E60: 런 전체 — 모든 행동 직후 restore(serialize(run)) = run, legalRunActions 동일', () => {
  let maxBytes = 0;
  let cur = newRun(easy, { seed: 2024 });
  for (let i = 0; i < 20000 && cur.screen !== 'over'; i++) {
    const s = serializeRun(cur);
    maxBytes = Math.max(maxBytes, new TextEncoder().encode(s).length);
    const r = restoreRun(easy, s);
    assert.deepEqual(r, cur, `${i}번째 행동 후`);
    assert.deepEqual(legalRunActions(easy, r), legalRunActions(easy, cur));
    cur = step(easy, cur, policy(easy, cur)).run;
  }
  assert.equal(cur.outcome, 'victory');
  assert.ok(maxBytes < MAX_SAVE_BYTES, `스냅샷 최대 ${maxBytes} 바이트`);
});

test('RULES E60: 런 전체에서 여러 지점 스냅샷 → 끝까지 이어한 최종 상태 해시가 연속 실행과 같다', () => {
  const start = newRun(easy, { seed: 8080 });
  const full = play(easy, start);
  const finalHash = hashState(full.run);
  const total = full.log.length;
  let cur = start;
  const points = [1, 7, Math.floor(total / 3), Math.floor(total / 2), total - 5];
  let done = 0;
  for (const p of points) {
    cur = play(easy, cur, p - done).run;
    done = p;
    const resumed = play(easy, roundTrip(easy, cur));
    assert.equal(hashState(resumed.run), finalHash, `${p}번째 행동 지점`);
    assert.deepEqual(resumed.log, full.log.slice(p), `${p}번째 이후 이벤트`);
  }
});

test('RULES E60: 연속 실행 해시는 결정적이고, 행동을 하면 해시가 바뀐다', () => {
  const a = play(easy, newRun(easy, { seed: 9 }), 30).run;
  const b = play(easy, newRun(easy, { seed: 9 }), 30).run;
  assert.equal(hashState(a), hashState(b));
  const c = play(easy, a, 1).run;
  assert.notEqual(hashState(c), hashState(a));
});

// ---------------------------------------------------------------- 검증(throw 없음)

test('계약 §11.1 validateRunSnapshot: 정상 스냅샷(맵·전투·보상·상점) → ok true, errors []', () => {
  const runs = [newRun(plain), enter(plain, newRun(plain), { type: 'combat', encounter: ['EN_slime_slot'] }),
    enter(plain, newRun(plain), { type: 'shop' }), enter(plain, newRun(plain), { type: 'rest' })];
  for (const r of runs) {
    for (const data of [serializeRun(r), JSON.parse(serializeRun(r))]) {
      const v = validateRunSnapshot(plain, data);
      assert.equal(v.ok, true, r.screen);
      assert.deepEqual(v.errors, []);
    }
  }
});

test('계약 §0.3 validateRunSnapshot: 절대 throw 하지 않는다(null·숫자·깨진 JSON·빈 객체·배열 → ok false)', () => {
  for (const bad of [null, undefined, 42, 'not json {', '{}', {}, [], true]) {
    let v;
    assert.doesNotThrow(() => {
      v = validateRunSnapshot(plain, bad);
    }, String(bad));
    assert.equal(v.ok, false, String(bad));
    assert.ok(Array.isArray(v.errors) && v.errors.length >= 1);
  }
});

test('계약 §11.1 restoreRun: v ≠ RUN_VERSION → BAD_STATE (validate 도 ok false)', () => {
  const data = JSON.parse(serializeRun(newRun(plain)));
  data.v = 2;
  assert.throws(() => restoreRun(plain, data), { code: 'BAD_STATE' });
  assert.equal(validateRunSnapshot(plain, data).ok, false);
});

test('계약 §11.1 restoreRun: 필수 키 누락(map·pouch·rng·stats) → BAD_STATE', () => {
  for (const k of ['map', 'pouch', 'rng', 'stats', 'modifiers', 'screen']) {
    const data = JSON.parse(serializeRun(newRun(plain)));
    delete data[k];
    assert.throws(() => restoreRun(plain, data), { code: 'BAD_STATE' }, k);
    assert.equal(validateRunSnapshot(plain, data).ok, false, k);
  }
});

test('계약 §11.1 restoreRun: JSON 이 아닌 문자열·null → BAD_STATE', () => {
  assert.throws(() => restoreRun(plain, '{"v":1,'), { code: 'BAD_STATE' });
  assert.throws(() => restoreRun(plain, null), { code: 'BAD_STATE' });
});

test('계약 §11.1 restoreRun: rng 스트림이 7개가 아니거나 정수가 아니면 BAD_STATE', () => {
  const a = JSON.parse(serializeRun(newRun(plain)));
  delete a.rng.bust;
  assert.throws(() => restoreRun(plain, a), { code: 'BAD_STATE' });
  const b = JSON.parse(serializeRun(newRun(plain)));
  b.rng.toss = 'x';
  assert.throws(() => restoreRun(plain, b), { code: 'BAD_STATE' });
});

test('계약 §11.1 restoreRun: 콘텐츠에 없는 ID(종족·유물·주머니 코인·소모품) → UNKNOWN_ID', () => {
  const cases = [
    (d) => { d.speciesId = 'SP_nope'; },
    (d) => { d.relics.push('REL_nope'); },
    (d) => { d.pouch.cards[0].id = 'COM_nope'; },
    (d) => { d.items[0] = 'ITM_nope'; },
  ];
  for (const mutate of cases) {
    const data = JSON.parse(serializeRun(newRun(plain)));
    mutate(data);
    assert.throws(() => restoreRun(plain, data), { code: 'UNKNOWN_ID' }, mutate.toString());
    assert.equal(validateRunSnapshot(plain, data).ok, false);
  }
});

test('계약 §11.1 restoreRun: 저장된 modifiers 가 재계산값과 다르면 BAD_STATE(조작 방지)', () => {
  const data = JSON.parse(serializeRun(newRun(plain)));
  data.modifiers.luckBase = 60;
  assert.throws(() => restoreRun(plain, data), { code: 'BAD_STATE' });
  assert.equal(validateRunSnapshot(plain, data).ok, false);
  const relic = JSON.parse(serializeRun(newRun(plain)));
  relic.relics.push('REL_mojo_jar'); // 유물만 추가하고 수정자 캐시는 그대로 → 불일치
  assert.throws(() => restoreRun(plain, relic), { code: 'BAD_STATE' });
});

test('계약 §11.2: runMods 와 일치하는 modifiers 는 복원된다(이벤트 수정자 재계산)', () => {
  const data = JSON.parse(serializeRun(newRun(plain)));
  data.runMods = [{ key: 'goldBonusPct', n: 10 }];
  data.modifiers.goldBonusPct = 10;
  const r = restoreRun(plain, data);
  assert.equal(r.modifiers.goldBonusPct, 10);
  assert.deepEqual(r.runMods, [{ key: 'goldBonusPct', n: 10 }]);
});

test('계약 §11.2 불변식 위반 모양(screen "battle" 인데 battle null) → BAD_STATE', () => {
  const data = JSON.parse(serializeRun(newRun(plain)));
  data.screen = 'battle';
  assert.throws(() => restoreRun(plain, data), { code: 'BAD_STATE' });
  assert.equal(validateRunSnapshot(plain, data).ok, false);
});

test('계약 §11.1: 거부된 행동은 스냅샷과 무관하게 같은 참조(복원본에서도)', () => {
  const r = roundTrip(plain, newRun(plain));
  assertRejected(dispatchRun(plain, r, { type: 'selectNode', node: 'boss' }), r, 'badNode');
});

test('RULES §14: 일일 런(daily)·도즈 런도 왕복 동일하고 이어하기 동일', () => {
  const run = newRun(easy, { seed: '20261226', daily: '2026-12-26', dose: 8 });
  const r = roundTrip(easy, run);
  assert.deepEqual(r, run);
  assert.equal(r.seed, '20261226');
  assertResumeSame(easy, run, 30, 'daily dose 8');
});
