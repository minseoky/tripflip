// FX65 × FX63: 코인별 타격 연출이 감독(DirectorV2)에 붙는 방식 — 묶음(같은 틱·같은 원형·사운드 1세트)·단일·기본 회귀·고르기 큐·가시 반격·설정 분기·사운드 게이트.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DirectorV2 } from '../../src/client/battle/v2/director.js';
import { EMPHASIS, createTempo } from '../../src/client/battle/v2/emphasis.js';
import { createHitFx, createSfxGate, MAX_INSTANCES } from '../../src/client/battle/v2/hitfx/index.js';

const TABLE = JSON.parse(fs.readFileSync(new URL('../../data/v2/hit_fx.json', import.meta.url), 'utf8'));
const ents = (v) => (v.fx ? [v] : [v.H, v.T].filter(Boolean));
const coinOf = (fx, tone) => Object.entries(TABLE.coins).find(([, v]) => ents(v).length === 1 && ents(v)[0].fx === fx && (!tone || ents(v)[0].tone === tone))[0];
const dmg = (target, o = {}) => ({ t: 'damage', source: 'player', target, amount: 10, blocked: 0, hpLoss: 10, hp: 5, kind: 'attack', hits: 1, inst: 'c1', ...o });
const death = (target) => ({ t: 'death', target, id: 'x' });

function env({ reduce = false, speed = 1, table = TABLE } = {}) {
  const st = { now: 0, hit: [], sfx: [], pop: [], layer: null, shakes: [], relicDef: null };
  const mkUnit = (id) => ({ instId: id, def: { id, size: 'normal' }, dying: false, sats: [], actor: { id: `art_${id}`, x: 300, y: 236, scale: 2, hit: (o) => st.hit.push([id, st.now, o]), die() {}, emote() {} } });
  const units = new Map(['a', 'b', 'c'].map((id) => [id, mkUnit(id)]));
  const E = {
    cfg: EMPHASIS, tempo: createTempo(EMPHASIS), enemyTempo: createTempo(EMPHASIS, EMPHASIS.enemyRepeat),
    disp: { player: { hp: 80, maxHp: 100 }, enemies: ['a', 'b', 'c'].map((id) => ({ instId: id, alive: true, hp: 20, maxHp: 20, block: 0, kind: 'normal' })), table: [], hand: [] },
    flights: new Map(), overlay: { bigText() {}, clearBig() {} }, camera: { kick() {} }, pulse: { relic: {}, item: {} },
    content: { getRelic: () => st.relicDef },
    ctx: { raw2: { hit_fx: table }, state: { run: { act: 1 } }, fx: { text() {}, vignette() {}, play() {}, burst() {}, glitch() {}, shake: (px, t) => st.shakes.push([px, t]), popup: (v, x) => st.pop.push([v, x, st.now]), setLayer: (n, l) => { st.layer = l; } } },
    audio: { playSfx: (n, o) => st.sfx.push([n, st.now, o]) },
    reduce: () => reduce, speed: () => speed, clearSuspense() {}, slowmo() {}, hitStop() {},
    stage: { player: { hit: (o) => st.hit.push(['player', st.now, o]) }, center: (id) => ({ x: { a: 392, b: 488, c: 584 }[id] || 500, y: 172 }), head: () => ({ y: 108 }), relayout() {}, unit: (id) => units.get(id) || null, hpBeat() {} },
  };
  return { E, st };
}
function run(gen, st) {
  for (let n = 0; n < 500; n++) {
    const r = gen.next();
    if (r.done) return;
    if (typeof r.value === 'number') st.now += r.value;
  }
  throw new Error('끝나지 않음');
}
function play(evs, { coins = { c1: { id: coinOf('burst', 'pepper') } }, ...o } = {}) {
  const { E, st } = env(o);
  const d = new DirectorV2(E);
  d.apply = () => {};
  d.job = { events: evs, coinIdx: new Map(Object.entries(coins)) };
  for (const ev of evs) run(d.doEvent(ev, d.job), st);
  return { d, st };
}
const names = (st) => st.sfx.map((s) => s[0]);
const ticksOf = (arr) => new Set(arr.map((x) => x[1]));

describe('묶음 비트 × 타격 연출', () => {
  const evs = () => [dmg('a'), dmg('b', { hpLoss: 4, blocked: 6 }), dmg('c', { hpLoss: 0, blocked: 10 })];
  test('같은 묶음 = 한 인스턴스·같은 틱 반응·사운드 1세트(기존 타격음 없음)', () => {
    const { d, st } = play(evs());
    assert.deepEqual(st.hit.map((h) => h[0]), ['a', 'b', 'c']);
    assert.equal(ticksOf(st.hit).size, 1, '피격 시작 틱 동일');
    assert.equal(d.hitfx.state().played, 1, '재생 1번(대상 3)');
    const n = names(st);
    assert.equal(n.filter((x) => x === 'sfx_hit_burst').length, 1, '원형 음 1회');
    assert.equal(n.filter((x) => x === 'sfx_hit_light' || x === 'sfx_hit_heavy').length, 0, '배정된 코인은 hit_light 대신 원형 음');
    assert.equal(n.filter((x) => x === 'sfx_block').length, 1, '전부 막힌 적의 방패음은 기존');
    assert.ok(st.layer && st.layer.render, 'fxplayer 레이어로 붙는다');
  });
  test('대상별 반응: 막히지 않은 적은 원형 반응(옵션 있음), 전부 막힌 적은 기본 피격', () => {
    const { st } = play(evs());
    const a = st.hit.find((h) => h[0] === 'a')[2]; const c = st.hit.find((h) => h[0] === 'c')[2];
    assert.equal(a.flash, 'yellow_4'); assert.ok(a.len >= 6);
    assert.deepEqual(c, { dir: 1 }, '기본 피격');
  });
  test('큰 피해가 섞이면 사운드 단계는 묶음 중 최대(heavy 밑깔기 1회)', () => {
    const e = [dmg('a', { hpLoss: 3, amount: 3 }), dmg('b', { hpLoss: 16, amount: 16 }), dmg('c', { hpLoss: 5, amount: 5 })];
    const { st } = play(e);
    assert.equal(names(st).filter((x) => x === 'sfx_hit_burst_implode' || x === 'sfx_hit_burst').length, 1);
    assert.equal(names(st).filter((x) => x === 'sfx_hit_heavy').length, 1);
  });
  test('한 마리뿐인 단일 피해도 원형 연출(기본 연출 대체)', () => {
    const { d, st } = play([dmg('a')]);
    assert.equal(d.hitfx.state().played, 1);
    assert.deepEqual(names(st), ['sfx_hit_burst']);
    assert.equal(st.hit.length, 1);
  });
  test('배정이 없거나 default 이면 기존 연출 그대로(sfx_hit_light/heavy, 인스턴스 0)', () => {
    const { d, st } = play([dmg('a')], { coins: { c1: { id: 'NO_SUCH' } } });
    assert.equal(d.hitfx.state().played, 0);
    assert.deepEqual(names(st), ['sfx_hit_light']);
    assert.deepEqual(st.hit[0][2], { dir: 1 });
    const none = play([dmg('a')], { table: null });
    assert.equal(none.d.hitfx, false);
    assert.deepEqual(names(none.st), ['sfx_hit_light']);
  });
  test('적 → 플레이어 피격·터짐은 기존(원형 없음)', () => {
    const { d, st } = play([dmg('player', { source: 'a', inst: null }), dmg('player', { kind: 'bust', inst: null })]);
    assert.equal(d.hitfx ? d.hitfx.state().played : 0, 0);
    assert.ok(names(st).every((n) => n === 'sfx_player_hurt'), names(st).join());
  });
  test('가시 반격: 맞은 적 몸에서 가시(spike.reflect), 플레이어 피격 소리·반응은 기존 그대로', () => {
    const e = [dmg('a', { hits: 1 }), { t: 'damage', source: 'a', target: 'player', amount: 2, blocked: 0, hpLoss: 2, hp: 70, kind: 'spikes', hits: 1, inst: null }];
    const { d, st } = play(e, { coins: { c1: { id: coinOf('blunt', 'neon') } } });
    assert.equal(d.hitfx.state().played, 2, '코인 타격 + 가시 반격');
    assert.ok(names(st).includes('sfx_player_hurt'));
    assert.ok(names(st).includes('sfx_hit_spike'));
  });
  test('즉시(speed 3 → fast) 에선 아무것도 그리지 않고 소리도 없다', () => {
    const { E, st } = env();
    const d = new DirectorV2(E);
    d.fast = true; d.apply = () => {};
    d.job = { events: [dmg('a')], coinIdx: new Map([['c1', { id: coinOf('burst') }]]) };
    run(d.doEvent(d.job.events[0], d.job), st);
    assert.equal(st.hit.length, 0); assert.equal(st.sfx.length, 0); assert.equal(st.layer, null);
  });
  test('효과 줄이기: 반응은 플래시 색만, 사운드는 그대로, 인스턴스는 코어 1프레임 6틱', () => {
    const { d, st } = play([dmg('a'), dmg('b'), dmg('c')], { reduce: true });
    const o = st.hit[0][2];
    assert.deepEqual(Object.keys(o).sort(), ['chroma', 'dir', 'fl', 'flash', 'len', 'push'].sort());
    assert.equal(o.push, 0); assert.equal(o.chroma, 0);
    assert.equal(names(st).filter((n) => n.startsWith('sfx_hit_burst')).length, 1);
    assert.equal(d.hitfx.state().played, 1);
    assert.deepEqual(st.shakes, []);
  });
  test('다단 히트: 타마다 따로 재생, 마지막 타만 길고 피치가 +1 st 씩', () => {
    const e = [dmg('a', { hits: 3, hpLoss: 6 }), dmg('a', { hits: 3, hpLoss: 6 }), dmg('a', { hits: 3, hpLoss: 6 })];
    const { d, st } = play(e, { coins: { c1: { id: coinOf('slash', 'claw') } } });
    assert.equal(d.hitfx.state().played, 3);
    const st3 = st.sfx.filter((s) => s[0] === 'sfx_hit_slash').map((s) => s[2].semitones);
    assert.equal(st3.length, 3);
    assert.ok(st3[1] > st3[0] - 2, `피치 ${st3}`);
  });
});

describe('무작위 대상 유물: 고르기 큐', () => {
  const relic = 'REL_eel_coil';
  test('유물 첫 타격은 6틱 큐(점 + sfx_hit_pick) 뒤에 피격, 같은 턴 두 번째는 큐 없음', () => {
    const trig = { t: 'trigger', owner: 'player', source: 'relic', id: relic, on: 'x' };
    const evs = [trig, dmg('a', { inst: null }), trig, dmg('b', { inst: null })];
    const { E, st } = env();
    st.relicDef = { triggers: [{ effects: [{ op: 'damage', target: 'randomEnemy', amount: 3 }] }] };
    const d = new DirectorV2(E);
    d.apply = () => {};
    d.job = { events: evs, coinIdx: new Map() };
    const t0 = st.now;
    run(d.doEvent(evs[0], d.job), st);
    run(d.doEvent(evs[1], d.job), st);
    assert.ok(names(st).includes('sfx_hit_pick'));
    assert.ok(st.hit[0][1] - t0 >= 6, `큐 6틱 선행 (${st.hit[0][1] - t0})`);
    const before = names(st).filter((n) => n === 'sfx_hit_pick').length;
    run(d.doEvent(evs[2], d.job), st);
    const at = st.now;
    run(d.doEvent(evs[3], d.job), st);
    assert.equal(names(st).filter((n) => n === 'sfx_hit_pick').length, before, '두 번째는 큐 없음');
    assert.ok(st.hit[1][1] - at < 6);
    assert.ok(names(st).filter((n) => n === 'sfx_hit_shock').length >= 2, '원형은 전기');
  });
});

describe('재생기·사운드 게이트', () => {
  test('동시 인스턴스 ≤ 4: 5번째는 가장 오래된 것을 끝낸다', () => {
    const units = new Map(['a'].map((id) => [id, { def: { size: 'normal' }, sats: [], actor: { id: 'x', x: 300, y: 236, scale: 2, hit() {} } }]));
    const hf = createHitFx({ stage: { center: () => ({ x: 400, y: 172 }), head: () => ({ y: 108 }), unit: (id) => units.get(id) }, onSfx() {} });
    for (let i = 0; i < 7; i++) hf.play({ fx: 'slash', tone: 'claw', level: 'normal', targets: [{ id: 'a' }] });
    assert.equal(hf.count(), MAX_INSTANCES);
    for (let k = 0; k < 40; k++) hf.update();
    assert.equal(hf.count(), 0, '길이가 끝나면 사라진다');
  });
  test('사운드 게이트: 6틱 창에 3개까지, 같은 원형 2초 안 반복은 ±1 st 교대, 2초 뒤엔 원래 음', () => {
    const g = createSfxGate();
    assert.equal(g.admit(0, 'slash', 0), 0);
    assert.equal(g.admit(1, 'slash', 0), 1, '같은 원형이 곧 다시 나면 +1');
    assert.equal(g.admit(2, 'slash', 0), -1, '그다음은 −1(교대)');
  });
  test('게이트: 4번째 보이스는 버린다, 창이 지나면 다시 받는다', () => {
    const g = createSfxGate();
    const r = [0, 1, 2, 3].map((t) => g.admit(t, `fx${t}`, 0));
    assert.deepEqual(r.map((x) => x === null), [false, false, false, true]);
    assert.notEqual(g.admit(10, 'fxN', 0), null);
  });
  test('같은 원형 연속: 피치 교대 +1 → −1 → +1, 2초(120틱) 뒤엔 첫 값으로', () => {
    const g = createSfxGate({ window: 1, max: 9 });
    const seq = [0, 20, 40, 60].map((t) => g.admit(t, 'blunt', 0));
    assert.deepEqual(seq, [0, 1, -1, 1]);
    assert.equal(g.admit(400, 'blunt', 0), 0);
  });
  test('즉시 속도(3)면 play 가 null', () => {
    const hf = createHitFx({ stage: { center: () => ({ x: 400, y: 172 }), head: () => ({ y: 108 }), unit: () => null }, getSpeed: () => 3 });
    assert.equal(hf.play({ fx: 'slash', tone: 'claw', level: 'normal', targets: [{ id: 'a' }] }), null);
  });
});
