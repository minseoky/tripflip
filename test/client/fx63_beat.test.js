// FX63: 전체 피해 묶음 비트 — 같은 효과가 모든 적에게 준 피해는 같은 틱에 한꺼번에 시작한다(순수 계획 + 감독 재생).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { planDamageBeat } from '../../src/client/battle/v2/beat.js';
import { hpBeatStep } from '../../src/client/battle/v2/hpbar_model.js';
import { DirectorV2 } from '../../src/client/battle/v2/director.js';
import { EMPHASIS, createTempo } from '../../src/client/battle/v2/emphasis.js';

const dmg = (target, o = {}) => ({ t: 'damage', source: 'player', target, amount: 10, blocked: 0, hpLoss: 10, hp: 5, kind: 'attack', hits: 1, inst: 'c1', ...o });
const death = (target) => ({ t: 'death', target, id: 'x' });
const kindOf = (id) => (id === 'boss1' ? 'boss' : 'normal');

describe('planDamageBeat — 묶는 기준', () => {
  test('같은 source·inst·kind 의 적 대상 damage 는 한 묶음, 죽은 적의 death 도 먹는다', () => {
    const ev = [dmg('a'), dmg('b', { hpLoss: 4, blocked: 6 }), death('b'), dmg('c'), { t: 'status', target: 'a' }];
    const p = planDamageBeat(ev, 0, kindOf);
    assert.equal(p.rounds.length, 1);
    assert.deepEqual(p.rounds[0].map((e) => e.target), ['a', 'b', 'c']);
    assert.deepEqual(p.deaths.map((e) => e.target), ['b']);
    assert.equal(p.end, 4, '다음 이벤트(status)는 묶음 밖 — 기존 순서 유지');
  });
  test('적이 하나뿐이거나 출처가 다르면 묶지 않는다(한 마리면 지금과 동일)', () => {
    assert.equal(planDamageBeat([dmg('a'), { t: 'block' }], 0, kindOf), null);
    assert.equal(planDamageBeat([dmg('a'), dmg('b', { inst: 'c2' })], 0, kindOf), null);
    assert.equal(planDamageBeat([dmg('a'), dmg('b', { source: 'relicX' })], 0, kindOf), null);
    assert.equal(planDamageBeat([dmg('player', { kind: 'bust' }), dmg('b')], 0, kindOf), null);
  });
  test('다단 히트: A1 A2 B1 B2 → 1타 [A,B], 2타 [A,B]', () => {
    const ev = [dmg('a', { hits: 2 }), dmg('a', { hits: 2 }), dmg('b', { hits: 2 }), dmg('b', { hits: 2 })];
    const p = planDamageBeat(ev, 0, kindOf);
    assert.equal(p.rounds.length, 2);
    assert.deepEqual(p.rounds.map((r) => r.map((e) => e.target)), [['a', 'b'], ['a', 'b']]);
  });
  test('가시 반격은 맞은 적의 타와 같은 비트에 든다', () => {
    const spike = { t: 'damage', source: 'a', target: 'player', kind: 'spikes', amount: 2, blocked: 0, hpLoss: 2, hp: 70, hits: 1, inst: null };
    const p = planDamageBeat([dmg('a'), spike, dmg('b')], 0, kindOf);
    assert.deepEqual(p.rounds[0].map((e) => e.target), ['a', 'player', 'b']);
  });
  test('보스 처치는 묶지 않는다: 그 보스의 damage 앞에서 끊는다', () => {
    const ev = [dmg('a'), dmg('b'), dmg('boss1'), death('boss1'), death('x')];
    const p = planDamageBeat(ev, 0, kindOf);
    assert.deepEqual(p.rounds[0].map((e) => e.target), ['a', 'b']);
    assert.equal(p.end, 2);
    assert.equal(planDamageBeat([dmg('a'), dmg('boss1'), death('boss1')], 0, kindOf), null);
  });
  test('보스가 살아 있으면(처치 아님) 같이 묶인다', () => {
    const p = planDamageBeat([dmg('a'), dmg('boss1')], 0, kindOf);
    assert.equal(p.rounds[0].length, 2);
  });
});

describe('hpBeatStep — 같은 길이·같은 시작', () => {
  test('모든 막대가 dur 틱에 같이 도착하고, 같은 틱에 시작한다', () => {
    const a = { t: 0, dur: 12, shown: 30, ghost: 1 };
    const b = { t: 0, dur: 12, shown: 10, ghost: 0.5 };
    const ra = []; const rb = [];
    for (let k = 0; k < 20; k++) { ra.push(hpBeatStep(a, 10, 0.3)); rb.push(hpBeatStep(b, 2, 0.1)); }
    assert.equal(ra.findIndex((r) => r.shown === 10), rb.findIndex((r) => r.shown === 2), '도착 틱 동일');
    assert.ok(ra[0].shown < 30 && rb[0].shown < 10, '첫 틱부터 줄기 시작');
    assert.equal(ra[19].ghost, 0.3);
  });
});

// ── 감독 재생: 틱 기록 환경 ──
function env({ reduce = false, speed = 1 } = {}) {
  const st = { now: 0, hit: [], pop: [], die: [], sfx: [], hpBeat: [] };
  const mkUnit = (id) => ({ instId: id, def: { id, size: 'normal' }, dying: false, sats: [], actor: { hit: () => st.hit.push([id, st.now]), die: () => st.die.push([id, st.now]), emote() {} } });
  const units = new Map(['a', 'b', 'c', 'd'].map((id) => [id, mkUnit(id)]));
  const E = {
    cfg: EMPHASIS, tempo: createTempo(EMPHASIS), enemyTempo: createTempo(EMPHASIS, EMPHASIS.enemyRepeat),
    disp: { player: { hp: 80, maxHp: 100 }, enemies: ['a', 'b', 'c', 'd'].map((id) => ({ instId: id, alive: true, hp: 20, maxHp: 20, block: 0, kind: 'normal' })), table: [], hand: [] },
    flights: new Map(), overlay: { bigText() {}, clearBig() {} }, camera: { kick() {} }, pulse: {},
    ctx: { fx: { text() {}, vignette() {}, play() {}, shake() {}, burst() {}, glitch() {}, popup: (v, x) => st.pop.push([v, x, st.now]) } },
    audio: { playSfx: (n) => st.sfx.push([n, st.now]) },
    reduce: () => reduce, speed: () => speed, clearSuspense() {}, slowmo() {}, hitStop() {},
    stage: {
      center: (id) => ({ x: { a: 300, b: 380, c: 460, d: 540 }[id] || 100, y: 200 }), head: () => ({ y: 100 }), relayout() {},
      unit: (id) => units.get(id) || null, hpBeat: (ids, dur) => st.hpBeat.push([ids.slice(), dur, st.now]),
    },
  };
  return { E, st };
}
/** 틱 단위로 제너레이터를 돌린다: 숫자 yield 만큼 시간이 흐른다. */
function run(d, gen, st) {
  for (let n = 0; n < 500; n++) {
    const r = gen.next();
    if (r.done) return;
    if (typeof r.value === 'number') st.now += r.value;
  }
  throw new Error('끝나지 않음');
}
const ids = (arr) => arr.map((x) => x[0]);
const ticks = (arr) => new Set(arr.map((x) => x[x.length - 1]));

describe('감독: 전체 피해는 같은 틱에 시작', () => {
  const evs = [dmg('a'), dmg('b', { hpLoss: 4, blocked: 6, hp: 0 }), death('b'), dmg('c', { hpLoss: 0, blocked: 10 }), dmg('d', { hpLoss: 20, hp: 0 }), death('d')];
  const play = (e, o) => {
    const { E, st } = env(o);
    const d = new DirectorV2(E);
    d.apply = (ev) => { if (ev.t === 'damage') { const en = E.disp.enemies.find((x) => x.instId === ev.target); if (en) en.hp = ev.hp; } };
    d.job = { events: evs };
    run(d, d.doEvent(evs[0], d.job), st);
    for (const ev of evs.slice(1)) run(d, d.doEvent(ev, d.job), st); // run() 이 하던 대로 나머지도 흘려 보낸다(묶음에 먹힌 건 건너뛴다)
    return st;
  };
  test('피격·팝업이 한 틱에 시작, 사망 시작 틱도 하나, 사운드는 종류마다 1회', () => {
    const st = play(evs);
    assert.deepEqual(ids(st.hit), ['a', 'b', 'c', 'd']);
    assert.equal(ticks(st.hit).size, 1, '피격 시작 틱 동일');
    assert.equal(st.pop.length >= 4, true);
    assert.equal(ticks(st.pop).size, 1, '숫자 팝업 시작 틱 동일');
    const names = st.sfx.map((s) => s[0]);
    assert.equal(names.filter((n) => n === 'sfx_hit_light' || n === 'sfx_hit_heavy').length, 1, '타격음 1회');
    assert.equal(names.filter((n) => n === 'sfx_block').length, 1, '방어음 1회');
    assert.deepEqual(ids(st.die), ['b', 'd']);
    assert.equal(ticks(st.die).size, 1, '사망 시작 틱 동일');
    assert.ok(st.die[0][1] > st.hit[0][1], '사망은 피격 뒤');
    assert.equal(st.hpBeat.length, 1);
    assert.deepEqual(st.hpBeat[0][0].sort(), ['a', 'b', 'c', 'd']);
  });
  test('효과 줄이기: 막대 보간 없이 즉시(dur 0), 시작 틱은 여전히 동일', () => {
    const st = play(evs, { reduce: true });
    assert.equal(st.hpBeat[0][1], 0);
    assert.equal(ticks(st.hit).size, 1);
  });
  test('즉시(fast): 연출 없이 상태만 반영', () => {
    const { E, st } = env();
    const d = new DirectorV2(E);
    d.fast = true;
    d.apply = () => {};
    d.job = { events: evs };
    run(d, d.doEvent(evs[0], d.job), st);
    assert.equal(st.hit.length, 0);
    assert.equal(st.pop.length, 0);
  });
  test('한 마리뿐이면 기존 재생(묶음 없음)', () => {
    const { E, st } = env();
    const d = new DirectorV2(E);
    d.apply = () => {};
    const one = [dmg('a')];
    d.job = { events: one };
    run(d, d.doEvent(one[0], d.job), st);
    assert.equal(st.hpBeat.length, 0);
    assert.equal(st.hit.length, 1);
  });
});
