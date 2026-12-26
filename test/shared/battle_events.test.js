// battle.js 이벤트 로그 테스트 (Q3, TDD). 정본: 계약서 §8.12 이벤트 표(+ §8.6 표시 순서), RULES §3·§8.
// 클라이언트 연출은 이벤트만으로 하므로 각 행동이 내는 이벤트 시퀀스·필드·값을 고정한다.
import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';
import { createBattle, dispatch, legalActions, intentView } from '../../src/shared/battle.js';
import {
  fixtureContent, makePouch, makeSetup, rngStateFor, mulberryNext, assertJsonRoundTrip, assertRejected,
  eventsOf, eventTypes, firstEvent,
} from '../helpers/index.js';

// ---------------------------------------------------------------------------------------------
// 픽스처 확장(테스트 전용). battle.test.js 와 같은 정의 중 이 파일에 필요한 것만.
// ---------------------------------------------------------------------------------------------
const RAR = { COM: 'common', UNC: 'uncommon' };
const coin = (id, cost, heads, H, T, extra = {}) => ({
  id, name: id, rarity: RAR[id.slice(0, 3)], species: null, cost, heads, edge: 2, trip: 1, tags: ['strike'],
  faces: { H: { ...H, text: 'h' }, T: { ...T, text: 't' } }, art: 'coin_test', ...extra,
});
const dmg = (n, x = {}) => ({ op: 'damage', n, ...x });
const EXTRA_COINS = [
  coin('COM_mushroom_drum', 2, 50, { payout: [dmg(4, { times: 3 })] }, { payout: [{ op: 'block', n: 5 }] }),
  coin('COM_ghost', 1, 50, { payout: [dmg(1)] }, { payout: [dmg(1)] }, { vanish: true }),
  coin('COM_cloner', 1, 50, { instant: [{ op: 'clone', target: 'last' }], payout: [dmg(2)] }, { payout: [dmg(2)] }),
  coin('COM_medic', 1, 50, { payout: [{ op: 'heal', n: 4 }] }, { payout: [{ op: 'gold', n: 5 }] }, { tags: ['guard'] }),
  coin('COM_stunner', 1, 50, { payout: [{ op: 'apply', status: 'stun', n: 1 }] }, { payout: [{ op: 'apply', status: 'stun', n: 1 }] }),
  coin('UNC_selfblink', 0, 50, { instant: [{ op: 'flip', target: 'choose' }] }, { instant: [{ op: 'retoss', target: 'choose' }] }, { tags: ['trick'] }),
  coin('COM_minter', 1, 50, { instant: [{ op: 'addCoin', coin: 'BAS_penny', to: 'hand' }] }, { payout: [dmg(1)] }),
];
const enemy = (id, kind, hp, moves, order) => ({
  id, name: id, kind, act: 1, hp, size: kind, moves, ai: { type: 'sequence', moves: order, loop: true }, art: 'alien_test',
});
const EXTRA_ENEMIES = [
  enemy('EN_test_caller', 'normal', 30, { call: { name: 'c', effects: [{ op: 'summon', enemy: 'EN_slime_slot' }] } }, ['call']),
];
const EXTRA_RELICS = [
  { id: 'REL_test_glove', name: 'g', kind: 'common', text: 't', art: 'relic_test',
    manual: { label: 'flip', perCombat: 1, effects: [{ op: 'flip', target: 'choose' }] } },
];
function extend(raw) {
  raw.coins.coins.push(...EXTRA_COINS);
  raw.enemies.enemies.push(...EXTRA_ENEMIES);
  raw.relics.relics.push(...EXTRA_RELICS);
}

let C;
before(async () => {
  C = await fixtureContent(extend);
});

// ---------------------------------------------------------------------------------------------
// 계약 §8.12 표: t → 항상 존재해야 하는 필드
// ---------------------------------------------------------------------------------------------
const TOSS_FIELDS = ['inst', 'id', 'handIndex', 'tableIndex', 'order', 'mode', 'cost', 'called', 'target', 'face', 'pH', 'pE', 'r1', 'r2',
  'hexUsed', 'edge', 'hit', 'miss', 'luckBefore', 'luckAfter', 'tripBefore', 'tripAfter', 'tripGain', 'safe', 'streakAt', 'bonus',
  'foresight', 'bustRisk'];
const VD = ['value', 'delta'];
const ISD = ['slot', 'id'];
const FIELDS = {
  battleStart: ['kind', 'player', 'enemies'], turnStart: ['side', 'turn', 'instId'], turnEnd: ['side', 'turn'],
  shuffle: ['count', 'initial'], draw: ['inst', 'id'], drawStop: ['reason', 'remaining'], toss: TOSS_FIELDS,
  bustCheck: ['inst', 'trip', 'safe', 'pBust', 'r', 'bust'], bust: ['lost', 'insts', 'selfDamage', 'kept'], bustCancelled: ['by'],
  streak: ['inst', 'streakAt', 'bonus', 'draw', 'mojo', 'calls'], flip: ['inst', 'from', 'to'],
  retoss: ['inst', 'from', 'face', 'pH', 'pE', 'r1', 'r2'], clone: ['inst', 'from', 'face', 'tableIndex'],
  vision: ['id', 'face', 'stacks'], fizzle: ['op', 'reason'],
  mojo: VD, luck: VD, trip: VD, calls: VD, foresight: VD, consume: ['src', 'amount'],
  cashoutStart: ['trip', 'hype', 'mult', 'coins'], payout: ['inst', 'id', 'face', 'miss', 'hit', 'mult'], cashoutEnd: [],
  damage: ['source', 'target', 'amount', 'blocked', 'hpLoss', 'hp', 'kind', 'hit', 'hits', 'inst'],
  block: ['target', 'delta', 'value', 'inst'], blockReset: ['target', 'from', 'to'], heal: ['target', 'amount', 'hp', 'inst'],
  maxHp: ['target', 'delta', 'maxHp', 'hp'], status: ['target', 'status', 'delta', 'value'], statusBlocked: ['target', 'status', 'reason'],
  coinMoved: ['inst', 'id', 'from', 'to', 'reason'], coinAdded: ['inst', 'id', 'to', 'temp'],
  choiceRequest: ['kind', 'options'], choiceMade: ['kind', 'inst'], choiceSkipped: ['kind'], trigger: ['owner', 'source', 'id', 'on'], triggerDepth: ['on'],
  itemUsed: ISD, itemGained: ISD, itemLost: ISD, relicUsed: ['id', 'uses'], relicSealed: ['id'], rewind: ['turn'],
  intent: ['instId', 'move', 'view', 'reason'], enemyMove: ['instId', 'move', 'name'], stunned: ['instId'],
  phase: ['instId', 'phase', 'phaseId'], summon: ['instId', 'id', 'slot', 'hp', 'maxHp'], summonFailed: ['id', 'reason'],
  death: ['target', 'id'], gold: ['delta'], ignored: ['op'], rejected: ['action', 'code', 'reason'], victory: ['turn'], defeat: ['turn'],
};
const ENUMS = {
  turnStart: { side: ['player', 'enemy'] }, turnEnd: { side: ['player', 'enemy'] }, drawStop: { reason: ['handFull', 'empty'] },
  toss: { mode: ['mojo', 'push'], face: ['H', 'T', 'E'] }, fizzle: { reason: ['noTarget', 'noOptions', 'tableFull', 'miss', 'selfOnly'] },
  damage: { kind: ['attack', 'nonAttack', 'spikes', 'melt', 'loseHp', 'bust'] }, statusBlocked: { reason: ['immune', 'vibeShield'] },
  coinMoved: {
    from: ['hand', 'draw', 'discard', 'vanish', 'table', 'gone'], to: ['hand', 'draw', 'discard', 'vanish', 'table', 'gone'],
    reason: ['cashout', 'bust', 'endTurn', 'discard', 'vanish', 'temp'],
  },
  intent: { reason: ['init', 'next', 'phase', 'react', 'summon'] }, summonFailed: { reason: ['full'] }, rejected: { code: ['BAD_ACTION'] },
};

// 이 파일의 모든 행동에서 나온 이벤트를 모아 마지막에 표 전체 적합성을 검사한다.
const ALL = [];

// ---------------------------------------------------------------------------------------------
// 헬퍼
// ---------------------------------------------------------------------------------------------
const RS = new Map();
function rs(p) {
  const k = p.join(',');
  if (!RS.has(k)) RS.set(k, rngStateFor(p));
  return RS.get(k);
}
// 다음 n 개 퍼센트가 pred 를 만족하는 실제 mulberry32 상태(유연한 rngStateFor).
function stateWhere(n, pred) {
  for (let s0 = 1; s0 < 5e6; s0++) {
    let s = s0;
    const p = [];
    for (let k = 0; k < n; k++) {
      const r = mulberryNext(s);
      p.push(Math.floor(r.value * 100));
      s = r.state;
    }
    if (pred(p)) return { state: s0, pcts: p };
  }
  throw new Error('stateWhere: 없음');
}
const H = [50, 0];
const T = [50, 99];
const E = [0];
const mod = (s, f) => {
  const c = structuredClone(s);
  f(c);
  return c;
};
function create(over = {}) {
  const r = createBattle(C, makeSetup(over));
  ALL.push(...r.events);
  return r;
}
function arrange(state, { hand, draw = [], discard = [] }) {
  const s = structuredClone(state);
  const all = new Map();
  for (const p of ['hand', 'drawPile', 'discardPile', 'vanishPile']) for (const c of s[p]) all.set(c.inst, c);
  const take = (list) => list.map((i) => {
    const c = all.get(i);
    all.delete(i);
    return c;
  });
  s.hand = take(hand);
  s.drawPile = take(draw);
  s.discardPile = take(discard);
  if (all.size) throw new Error('arrange: 남은 코인');
  return s;
}
function deal(ids, over = {}, piles = {}) {
  const pouch = makePouch(ids);
  const { state } = create({ pouch, ...over });
  const insts = pouch.map((c) => c.inst);
  const discard = piles.discard ?? [];
  const hand = piles.hand ?? insts.slice(0, Math.min(5, insts.length));
  const draw = piles.draw ?? insts.filter((i) => !hand.includes(i) && !discard.includes(i));
  return arrange(state, { hand, draw, discard });
}
const JABS = ['BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab'];
function run(state, action) {
  const r = dispatch(C, state, action);
  ALL.push(...r.events);
  if (r.events[0] && r.events[0].t === 'rejected') assert.fail(`거부됨: ${JSON.stringify(r.events[0])}`);
  return r;
}
function toss(state, inst, face, opts = {}) {
  const s = structuredClone(state);
  if (face) s.rng.toss = rs(face);
  if (opts.bust) s.rng.bust = rs(opts.bust);
  const a = { type: 'toss', inst };
  if (opts.call) a.call = opts.call;
  return run(s, a);
}
const cashout = (s) => run(s, { type: 'cashout' });
// events 안에서 preds 가 순서대로(엄격 증가 인덱스) 나타나는지.
function assertOrder(events, preds, label = '') {
  let at = -1;
  for (const [i, p] of preds.entries()) {
    const f = typeof p === 'string' ? (e) => e.t === p : p;
    const k = events.findIndex((e, j) => j > at && f(e));
    assert.ok(k > at, `${label} 순서 ${i} 번째 조건을 ${at} 뒤에서 찾지 못함: ${eventTypes(events).join(',')}`);
    at = k;
  }
}
// 객체가 expected 의 키·값을 모두 가진다(추가 키 허용).
function like(actual, expected, label) {
  assert.ok(actual, `${label}: 이벤트 없음`);
  for (const [k, v] of Object.entries(expected)) assert.deepEqual(actual[k], v, `${label}.${k}`);
}
// H T H 로 trip 3 → 손 k4 k5, 모조 0
function three(over = {}) {
  let s = deal(JABS, over);
  s = toss(s, 'k1', H).state;
  s = toss(s, 'k2', T).state;
  return toss(s, 'k3', H).state;
}

// =============================================================================================
describe('전투 시작 이벤트 계약 §8.6·§8.12', () => {
  test('battleStart 가 첫 이벤트: kind·player·enemies(instId,id,slot,hp,maxHp)', () => {
    const { events } = create();
    assert.deepEqual(events[0], {
      t: 'battleStart', kind: 'normal', player: { hp: 70, maxHp: 70 },
      enemies: [{ instId: 'e0', id: 'EN_slime_slot', slot: 0, hp: 24, maxHp: 24 }],
    });
  });

  test('순서: battleStart → shuffle{initial} → intent{init} → turnStart{player,1} → draw ×5(손 순서)', () => {
    const { state, events } = create();
    assertOrder(events, ['battleStart', 'shuffle', 'intent', (e) => e.t === 'turnStart' && e.side === 'player', 'draw']);
    like(firstEvent(events, 'shuffle'), { count: 5, initial: true }, 'shuffle');
    like(firstEvent(events, 'intent'), { instId: 'e0', move: 'chip', reason: 'init' }, 'intent');
    like(firstEvent(events, 'turnStart'), { side: 'player', turn: 1 }, 'turnStart');
    const draws = eventsOf(events, 'draw');
    assert.deepEqual(draws.map((e) => [e.inst, e.id]), state.hand.map((c) => [c.inst, c.id]));
  });

  test('intent.view = intentView 결과(예측 7)', () => {
    const { state, events } = create();
    const iv = firstEvent(events, 'intent').view;
    assert.deepEqual(iv, intentView(C, state, 'e0'));
    assert.equal(iv.damage, 7);
  });

  test('유물 combatStart: 셔플 뒤·첫 의도 전에 trigger{relic} → status{blessed +1}', () => {
    const { events } = create({ relics: ['REL_lucky_antenna'] });
    const isTrig = (e) => e.t === 'trigger' && e.source === 'relic' && e.id === 'REL_lucky_antenna' && e.on === 'combatStart';
    const isStatus = (e) => e.t === 'status' && e.target === 'player' && e.status === 'blessed' && e.delta === 1 && e.value === 1;
    assertOrder(events, ['shuffle', isTrig, isStatus, 'intent']);
  });

  test('drawStop: 더미 소진 empty(remaining 2) / 손 상한 handFull(remaining 2)', () => {
    const a = create({ pouch: makePouch(['BAS_jab', 'BAS_jab', 'BAS_jab']) }).events;
    assert.equal(eventsOf(a, 'draw').length, 3);
    like(firstEvent(a, 'drawStop'), { reason: 'empty', remaining: 2 }, 'drawStop');
    const ids = Array.from({ length: 12 }, () => 'BAS_jab');
    const b = create({ pouch: makePouch(ids), extraModifiers: [{ drawPerTurn: 7 }] }).events;
    assert.equal(eventsOf(b, 'draw').length, 10);
    like(firstEvent(b, 'drawStop'), { reason: 'handFull', remaining: 2 }, 'drawStop');
  });
});

// =============================================================================================
describe('toss 이벤트 계약 §8.12 toss·§8.6 표시 순서', () => {
  test('계약 §8.12 예: 손 [k1 잽], 콜 H, r1 40·r2 12 → 정확히 5 이벤트', () => {
    const s = deal(['BAS_jab']);
    const r = toss(s, 'k1', [40, 12], { call: 'H' });
    assert.deepEqual(r.events, [
      { t: 'toss', inst: 'k1', id: 'BAS_jab', handIndex: 0, tableIndex: 0, order: 1, mode: 'mojo', cost: 1, called: 'H', target: 'e0',
        face: 'H', pH: 50, pE: 2, r1: 40, r2: 12, hexUsed: false, edge: false, hit: true, miss: false, luckBefore: 0, luckAfter: 5,
        tripBefore: 0, tripAfter: 1, tripGain: 1, safe: 4, streakAt: 1, bonus: 0, foresight: 0, bustRisk: false },
      { t: 'mojo', value: 2, delta: -1 },
      { t: 'calls', value: 0, delta: -1 },
      { t: 'luck', value: 5, delta: 5 },
      { t: 'trip', value: 1, delta: 1 },
    ]);
  });

  test('toss 이벤트는 표의 필드를 정확히 가진다(+t)', () => {
    const r = toss(deal(JABS), 'k3', T);
    const ev = firstEvent(r.events, 'toss');
    assert.deepEqual(Object.keys(ev).sort(), ['t', ...TOSS_FIELDS].sort());
    like(ev, { inst: 'k3', handIndex: 2, tableIndex: 0, called: null, hit: null, miss: false, face: 'T', r1: 50, r2: 99 }, 'toss');
  });

  test('가장자리: face E·r1·r2 null·edge true, 콜 T 도 hit', () => {
    const r = toss(deal(JABS), 'k1', E, { call: 'T' });
    like(firstEvent(r.events, 'toss'), { face: 'E', r1: 0, r2: null, edge: true, hit: true, miss: false, hexUsed: false, pE: 2 }, 'toss');
  });

  test('저주(hex): hexUsed true·r1·r2 null·face T', () => {
    const s = mod(deal(JABS), (x) => { x.player.statuses = { hex: 1 }; });
    const r = run(s, { type: 'toss', inst: 'k1' });
    like(firstEvent(r.events, 'toss'), { face: 'T', hexUsed: true, r1: null, r2: null, edge: false }, 'toss');
  });

  test('콜 빗나감: hit false·miss true·luckBefore 0·luckAfter −5, luck{−5}·calls{0,−1}', () => {
    const r = toss(deal(JABS), 'k1', T, { call: 'H' });
    like(firstEvent(r.events, 'toss'), { called: 'H', face: 'T', hit: false, miss: true, luckBefore: 0, luckAfter: -5 }, 'toss');
    like(firstEvent(r.events, 'luck'), { value: -5, delta: -5 }, 'luck');
    like(firstEvent(r.events, 'calls'), { value: 0, delta: -1 }, 'calls');
  });

  test('§8.6 순서: toss → mojo → calls → luck → trip → streak (2번째 코인 콜 H 적중, 스트릭 2)', () => {
    let s = toss(deal(JABS), 'k1', H).state;
    const r = toss(s, 'k2', H, { call: 'H' });
    assert.deepEqual(eventTypes(r.events), ['toss', 'mojo', 'calls', 'luck', 'trip', 'streak']);
    assert.deepEqual(firstEvent(r.events, 'streak'), { t: 'streak', inst: 'k2', streakAt: 2, bonus: 2, draw: 0, mojo: 0, calls: 0 });
    like(firstEvent(r.events, 'toss'), { streakAt: 2, bonus: 2, order: s.table[0].order + 1 }, 'toss');
  });

  test('스트릭 3: streak{draw 1} 뒤에 draw 이벤트', () => {
    let s = deal(['BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']);
    s = toss(s, 'k1', H).state;
    s = toss(s, 'k2', H).state;
    const r = toss(s, 'k3', H);
    assertOrder(r.events, [
      (e) => e.t === 'streak' && e.streakAt === 3 && e.bonus === 2 && e.draw === 1 && e.mojo === 0 && e.calls === 0,
      (e) => e.t === 'draw' && e.inst === 'k6' && e.id === 'BAS_jab',
    ]);
  });

  test('즉시 효과 이벤트: 페니 H(비용 0) → toss·trip·luck{10}·draw (모조 변화 0 은 생략)', () => {
    const s = deal(['BAS_penny', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']);
    const r = toss(s, 'k1', H);
    assert.deepEqual(eventTypes(r.events), ['toss', 'trip', 'luck', 'draw']);
    like(firstEvent(r.events, 'luck'), { value: 10, delta: 10 }, 'luck');
    like(firstEvent(r.events, 'draw'), { inst: 'k6' }, 'draw');
  });

  test('푸시: mode push·tripBefore 3·tripAfter 5·tripGain 2·bustRisk true → bustCheck{5,4,20,r,false}, mojo 이벤트 없음', () => {
    const r = toss(three(), 'k4', T, { bust: [99] });
    like(firstEvent(r.events, 'toss'), { mode: 'push', tripBefore: 3, tripAfter: 5, tripGain: 2, safe: 4, bustRisk: true }, 'toss');
    assert.deepEqual(firstEvent(r.events, 'bustCheck'), { t: 'bustCheck', inst: 'k4', trip: 5, safe: 4, pBust: 20, r: 99, bust: false });
    assert.equal(firstEvent(r.events, 'mojo'), undefined);
    assertOrder(r.events, ['toss', 'trip', 'bustCheck']);
  });

  test('판정 없는 토스는 bustRisk false, bustCheck 없음', () => {
    const r = toss(deal(JABS), 'k1', H);
    assert.equal(firstEvent(r.events, 'toss').bustRisk, false);
    assert.equal(firstEvent(r.events, 'bustCheck'), undefined);
  });
});

// =============================================================================================
describe('배드 트립 이벤트 계약 §8.9', () => {
  test('버스트: bustCheck{bust} → bust{lost,insts,selfDamage,kept} → coinMoved(bust)×4 → damage{bust} → trip{0}', () => {
    // 틸트 1 → safe 3, 푸시로 trip 5 → pBust 40, r 39 → 버스트. 자해 floor(4×100/100)=4.
    const r = toss(three({ playerStatus: { tilt: 1 } }), 'k4', T, { bust: [39] });
    assert.deepEqual(firstEvent(r.events, 'bustCheck'), { t: 'bustCheck', inst: 'k4', trip: 5, safe: 3, pBust: 40, r: 39, bust: true });
    assert.deepEqual(firstEvent(r.events, 'bust'), { t: 'bust', lost: 4, insts: ['k1', 'k2', 'k3', 'k4'], selfDamage: 4, kept: false });
    const moved = eventsOf(r.events, 'coinMoved');
    assert.deepEqual(moved.map((e) => [e.inst, e.from, e.to, e.reason]), [
      ['k1', 'table', 'discard', 'bust'], ['k2', 'table', 'discard', 'bust'], ['k3', 'table', 'discard', 'bust'], ['k4', 'table', 'discard', 'bust'],
    ]);
    like(eventsOf(r.events, 'damage').find((e) => e.kind === 'bust'), { target: 'player', amount: 4, blocked: 0, hpLoss: 4, hp: 66 }, 'damage');
    assertOrder(r.events, ['bustCheck', 'bust', 'coinMoved', (e) => e.t === 'damage' && e.kind === 'bust', (e) => e.t === 'trip' && e.value === 0]);
  });

  test('보험: trigger{relic,beforeBust} → bustCancelled{by}, bust 없음; 두 번째(once 소진)는 실제 버스트', () => {
    const r1 = toss(three({ relics: ['REL_insurance'] }), 'k4', T, { bust: [0] });
    assertOrder(r1.events, [
      (e) => e.t === 'bustCheck' && e.bust === true,
      (e) => e.t === 'trigger' && e.source === 'relic' && e.id === 'REL_insurance' && e.on === 'beforeBust',
      (e) => e.t === 'bustCancelled' && e.by === 'REL_insurance',
    ]);
    assert.equal(firstEvent(r1.events, 'bust'), undefined);
    assert.equal(r1.state.player.trip, 4);
    assert.equal(r1.state.table.length, 4);
    const r2 = toss(r1.state, 'k5', H, { bust: [0] }); // 푸시 trip 6 → pBust 40
    like(firstEvent(r2.events, 'bust'), { lost: 5, selfDamage: 5, kept: false }, 'bust');
    assert.equal(firstEvent(r2.events, 'bustCancelled'), undefined);
  });
});

// =============================================================================================
describe('정산·턴 진행 이벤트 계약 §8.6', () => {
  test('cashout 한 번의 전체 순서: 정산 → 턴 종료 → 적 턴 → 다음 플레이어 턴', () => {
    const s = toss(deal(JABS), 'k1', H).state;
    const r = cashout(s);
    assertOrder(r.events, [
      'cashoutStart', 'payout', (e) => e.t === 'damage' && e.source === 'player',
      (e) => e.t === 'coinMoved' && e.reason === 'cashout', 'cashoutEnd',
      (e) => e.t === 'turnEnd' && e.side === 'player',
      (e) => e.t === 'turnStart' && e.side === 'enemy' && e.instId === 'e0',
      (e) => e.t === 'enemyMove' && e.instId === 'e0',
      (e) => e.t === 'damage' && e.source === 'e0' && e.target === 'player',
      (e) => e.t === 'intent' && e.reason === 'next',
      (e) => e.t === 'turnEnd' && e.side === 'enemy',
      (e) => e.t === 'turnStart' && e.side === 'player' && e.turn === 2,
      'draw',
    ]);
  });

  test('cashoutStart{trip,hype,mult,coins} 과 payout{inst,id,face,miss,hit,mult}(콜 없음 hit null)', () => {
    let s = toss(deal(JABS), 'k1', H).state;
    s = toss(s, 'k2', T).state;
    const r = cashout(s);
    assert.deepEqual(firstEvent(r.events, 'cashoutStart'), { t: 'cashoutStart', trip: 2, hype: 0, mult: 12, coins: 2 });
    assert.deepEqual(eventsOf(r.events, 'payout'), [
      { t: 'payout', inst: 'k1', id: 'BAS_jab', face: 'H', miss: false, hit: null, mult: 12 },
      { t: 'payout', inst: 'k2', id: 'BAS_jab', face: 'T', miss: false, hit: null, mult: 12 },
    ]);
  });

  test('damage{amount=흡수 전, blocked, hpLoss, hp, kind attack, inst}: 적 방어 5 에 잽 H 6', () => {
    const s = mod(toss(deal(JABS), 'k1', H).state, (x) => { x.enemies[0].block = 5; });
    const r = cashout(s);
    like(eventsOf(r.events, 'damage').find((e) => e.source === 'player'),
      { target: 'e0', amount: 6, blocked: 5, hpLoss: 1, hp: 23, kind: 'attack', inst: 'k1' }, 'damage');
  });

  test('다단 피해: 1타마다 damage, hits 3·hit 연속', () => {
    const s = toss(deal(['COM_mushroom_drum', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']), 'k1', H).state;
    const d = eventsOf(cashout(s).events, 'damage').filter((e) => e.source === 'player');
    assert.equal(d.length, 3);
    assert.deepEqual(d.map((e) => e.hits), [3, 3, 3]);
    assert.deepEqual(d.map((e) => e.hit - d[0].hit), [0, 1, 2]);
    assert.deepEqual(d.map((e) => e.amount), [4, 4, 4]);
  });

  test('block{target,delta,value,inst}: 껍질 H → +6', () => {
    const s = toss(deal(['BAS_shell', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']), 'k1', H).state;
    assert.deepEqual(eventsOf(cashout(s).events, 'block').find((e) => e.target === 'player'), { t: 'block', target: 'player', delta: 6, value: 6, inst: 'k1' });
  });

  test('heal 은 실제 회복 > 0 일 때만 / gold{delta}', () => {
    const full = toss(deal(['COM_medic', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']), 'k1', H).state;
    assert.equal(firstEvent(cashout(full).events, 'heal'), undefined);
    const hurt = toss(mod(deal(['COM_medic', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']), (x) => { x.player.hp = 50; }), 'k1', H).state;
    assert.deepEqual(firstEvent(cashout(hurt).events, 'heal'), { t: 'heal', target: 'player', amount: 4, hp: 54, inst: 'k1' });
    const g = toss(deal(['COM_medic', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']), 'k1', T).state;
    assert.deepEqual(firstEvent(cashout(g).events, 'gold'), { t: 'gold', delta: 5 });
  });

  test('coinMoved: 정산(table→discard / vanish 코인 → vanish / temp → gone), 턴 종료(hand→discard, endTurn)', () => {
    let s = deal(['COM_ghost', 'COM_cloner', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']);
    s = toss(s, 'k1', T).state;
    s = toss(s, 'k2', H).state; // t1 복제
    const r = cashout(s);
    const m = eventsOf(r.events, 'coinMoved');
    const byInst = (i, reason) => m.find((e) => e.inst === i && e.reason === reason);
    like(byInst('k1', 'cashout'), { from: 'table', to: 'vanish', id: 'COM_ghost' }, 'ghost');
    like(byInst('k2', 'cashout'), { from: 'table', to: 'discard' }, 'cloner');
    like(byInst('t1', 'cashout'), { from: 'table', to: 'gone', id: 'COM_cloner' }, 'temp');
    const endTurn = m.filter((e) => e.reason === 'endTurn');
    assert.deepEqual(endTurn.map((e) => [e.inst, e.from, e.to]), [['k3', 'hand', 'discard'], ['k4', 'hand', 'discard'], ['k5', 'hand', 'discard']]);
  });

  test('status 감소 이벤트: 약화 1 → status{player, weak, −1, 0}', () => {
    const s = mod(deal(JABS), (x) => { x.player.statuses = { weak: 1 }; });
    like(eventsOf(cashout(s).events, 'status').find((e) => e.status === 'weak'), { target: 'player', delta: -1, value: 0 }, 'status');
  });

  test('blockReset{target, from, to}: 남은 방어 13 → 턴 시작 0', () => {
    const s = mod(deal(JABS), (x) => { x.player.block = 20; });
    const r = cashout(s);
    like(eventsOf(r.events, 'blockReset').find((e) => e.target === 'player'), { from: 13, to: 0 }, 'blockReset');
    assertOrder(r.events, [(e) => e.t === 'turnStart' && e.side === 'player', (e) => e.t === 'blockReset' && e.target === 'player']);
  });

  test('적 턴: turnStart{enemy,instId} · enemyMove{move,name} · damage{e0→player, 7} · intent{next, guard, view}', () => {
    const r = cashout(deal(JABS));
    like(eventsOf(r.events, 'turnStart').find((e) => e.side === 'enemy'), { turn: 1, instId: 'e0' }, 'turnStart');
    assert.deepEqual(firstEvent(r.events, 'enemyMove'), { t: 'enemyMove', instId: 'e0', move: 'chip', name: C.getEnemy('EN_slime_slot').moves.chip.name });
    like(eventsOf(r.events, 'damage').find((e) => e.source === 'e0'), { target: 'player', amount: 7, blocked: 0, hpLoss: 7, hp: 63, kind: 'attack', inst: null }, 'damage');
    const it = eventsOf(r.events, 'intent').find((e) => e.reason === 'next');
    like(it, { instId: 'e0', move: 'guard' }, 'intent');
    assert.equal(it.view.icon, 'defend');
  });

  test('기절: stunned{instId} 이 enemyMove 를 대신한다', () => {
    const r = cashout(mod(deal(JABS), (x) => { x.enemies[0].statuses = { stun: 1 }; }));
    assert.deepEqual(firstEvent(r.events, 'stunned'), { t: 'stunned', instId: 'e0' });
    assert.equal(firstEvent(r.events, 'enemyMove'), undefined);
  });

  test('승리: death{target,id} → victory{turn} 가 마지막, 이후 적 턴 없음', () => {
    const s = toss(mod(deal(JABS), (x) => { x.enemies[0].hp = 5; }), 'k1', H).state;
    const r = cashout(s);
    assertOrder(r.events, [(e) => e.t === 'death' && e.target === 'e0' && e.id === 'EN_slime_slot', 'victory']);
    assert.deepEqual(r.events.at(-1), { t: 'victory', turn: 1 });
    assert.equal(r.events.find((e) => e.t === 'turnStart' && e.side === 'enemy'), undefined);
  });

  test('패배: defeat{turn} 가 마지막', () => {
    const r = cashout(mod(deal(JABS), (x) => { x.player.hp = 5; }));
    assert.deepEqual(r.events.at(-1), { t: 'defeat', turn: 1 });
  });

  test('rejected{action,code,reason} 만 단독으로', () => {
    const s = deal(JABS);
    const r = dispatch(C, s, { type: 'toss', inst: 'k42' });
    ALL.push(...r.events);
    assert.deepEqual(r.events, [{ t: 'rejected', action: 'toss', code: 'BAD_ACTION', reason: 'notInHand' }]);
    const u = dispatch(C, s, { type: 'dance' });
    assertRejected(u, s, 'unknownAction');
  });
});

// =============================================================================================
describe('테이블 조작·소환·단계 이벤트', () => {
  test('flip{inst,from,to}: 거울 H 가 앞 코인 T→H', () => {
    let s = deal(['BAS_jab', 'UNC_mirror', 'BAS_jab', 'BAS_jab', 'BAS_jab']);
    s = toss(s, 'k1', T).state;
    const r = toss(s, 'k2', H);
    assert.deepEqual(firstEvent(r.events, 'flip'), { t: 'flip', inst: 'k1', from: 'T', to: 'H' });
    assertOrder(r.events, ['toss', 'flip']);
  });

  test('fizzle{op flip, noTarget}: 첫 코인 거울의 flip prev', () => {
    const r = toss(deal(['UNC_mirror', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']), 'k1', H);
    like(firstEvent(r.events, 'fizzle'), { op: 'flip', reason: 'noTarget' }, 'fizzle');
    assert.equal(firstEvent(r.events, 'flip'), undefined);
  });

  test('retoss{inst,from,face,pH,pE,r1,r2}: 거울 T 가 앞 코인 재굴림(rng.toss 2+2 소비)', () => {
    let s = toss(deal(['BAS_jab', 'UNC_mirror', 'BAS_jab', 'BAS_jab', 'BAS_jab']), 'k1', T).state;
    // 거울: r1 ≥ 2, r2 ≥ 50 → T. 리토스: r1 ≥ 2(가장자리 아님), r2 로 면.
    const w = stateWhere(4, (p) => p[0] >= 2 && p[1] >= 50 && p[2] >= 2);
    s = mod(s, (x) => { x.rng.toss = w.state; });
    const r = run(s, { type: 'toss', inst: 'k2' });
    const face = w.pcts[3] < 50 ? 'H' : 'T';
    assert.deepEqual(firstEvent(r.events, 'retoss'), { t: 'retoss', inst: 'k1', from: 'T', face, pH: 50, pE: 2, r1: w.pcts[2], r2: w.pcts[3] });
    assert.equal(r.state.table[0].face, face);
    let st = w.state;
    for (let i = 0; i < 4; i++) st = mulberryNext(st).state;
    assert.equal(r.state.rng.toss, st);
  });

  test('clone{inst t1, from, face, tableIndex} 후 복제 코인 스트릭 평가(streak 이벤트)', () => {
    const r = toss(deal(['COM_cloner', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']), 'k1', H);
    assert.deepEqual(firstEvent(r.events, 'clone'), { t: 'clone', inst: 't1', from: 'k1', face: 'H', tableIndex: 1 });
    assertOrder(r.events, ['clone', (e) => e.t === 'streak' && e.inst === 't1' && e.streakAt === 2 && e.bonus === 2]);
    const t1 = r.state.table[1];
    assert.deepEqual([t1.inst, t1.temp, t1.face, t1.called, t1.pushed], ['t1', true, 'H', null, false]);
    assert.equal(r.state.player.trip, 1);
  });

  test('coinAdded{inst t1, id, to hand, temp true}', () => {
    const r = toss(deal(['COM_minter', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']), 'k1', H);
    assert.deepEqual(firstEvent(r.events, 'coinAdded'), { t: 'coinAdded', inst: 't1', id: 'BAS_penny', to: 'hand', temp: true });
    assert.equal(r.state.hand.at(-1).inst, 't1');
    assert.equal(r.state.hand.at(-1).temp, true);
  });

  test('vision{id,face,stacks} 등록 → 이후 H 토스에 trigger{vision,tossed} + luck{+5}', () => {
    let s = deal(['RAR_third_eye', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']);
    const r1 = toss(s, 'k1', H);
    assert.deepEqual(firstEvent(r1.events, 'vision'), { t: 'vision', id: 'RAR_third_eye', face: 'H', stacks: 1 });
    assert.deepEqual(r1.state.player.visions, [{ id: 'RAR_third_eye', face: 'H', up: 0, stacks: 1 }]);
    s = r1.state;
    const r2 = toss(s, 'k2', H);
    assertOrder(r2.events, [
      'toss',
      (e) => e.t === 'trigger' && e.source === 'vision' && e.id === 'RAR_third_eye' && e.on === 'tossed',
      (e) => e.t === 'luck' && e.delta === 5,
    ]);
    assert.equal(r2.state.player.luck - s.player.luck, 5);
  });

  test('summon{instId e1,id,slot 1,hp,maxHp} + intent{e1, summon}', () => {
    const r = cashout(deal(JABS, { enemies: ['EN_test_caller'] }));
    assert.deepEqual(firstEvent(r.events, 'summon'), { t: 'summon', instId: 'e1', id: 'EN_slime_slot', slot: 1, hp: 24, maxHp: 24 });
    like(eventsOf(r.events, 'intent').find((e) => e.instId === 'e1'), { move: 'chip', reason: 'summon' }, 'intent');
  });

  test('summonFailed{id, full}: 생존 적 3명', () => {
    const r = cashout(deal(JABS, { enemies: ['EN_test_caller', 'EN_slime_slot', 'EN_slime_slot'] }));
    assert.deepEqual(firstEvent(r.events, 'summonFailed'), { t: 'summonFailed', id: 'EN_slime_slot', reason: 'full' });
    assert.equal(r.state.enemies.length, 3);
  });

  test('단계 전환(하우스 hpPct ≤ 50): phase{instId,1,p2} → onEnter 힘 +2 → intent{phase, deal}', () => {
    const scale = { hpPct: 100, bossHpPct: 100, bossDmgPct: 100, strength: 0, houseHp: 100, sealRelic: false };
    let s = mod(deal(JABS, { kind: 'boss', enemies: ['BOSS_the_house'], enemyScale: scale }), (x) => { x.enemies[0].hp = 52; });
    s = toss(s, 'k1', H).state; // 정산 6 → 46/100
    const r = cashout(s);
    assertOrder(r.events, [
      (e) => e.t === 'damage' && e.source === 'player' && e.hp === 46,
      (e) => e.t === 'phase' && e.instId === 'e0' && e.phase === 1 && e.phaseId === 'p2',
      (e) => e.t === 'status' && e.target === 'e0' && e.status === 'strength' && e.delta === 2,
      (e) => e.t === 'intent' && e.instId === 'e0' && e.move === 'deal' && e.reason === 'phase',
    ]);
  });

  test('statusBlocked{target,status,immune}: 하우스에 기절 부여', () => {
    const scale = { hpPct: 100, bossHpPct: 100, bossDmgPct: 100, strength: 0, houseHp: 200, sealRelic: false };
    const s = toss(deal(['COM_stunner', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab'], { kind: 'boss', enemies: ['BOSS_the_house'], enemyScale: scale }), 'k1', H).state;
    const r = cashout(s);
    assert.deepEqual(firstEvent(r.events, 'statusBlocked'), { t: 'statusBlocked', target: 'e0', status: 'stun', reason: 'immune' });
  });
});

// =============================================================================================
describe('소모품·유물·선택 대기 이벤트 계약 §8.4·§8.5·§8.10', () => {
  test('useItem: itemUsed{slot,id} + trip{0,−3}, 슬롯 비움', () => {
    const s = mod(three(), (x) => { x.items = ['ITM_trip_candy', null, null]; });
    const r = run(s, { type: 'useItem', slot: 0 });
    assert.deepEqual(firstEvent(r.events, 'itemUsed'), { t: 'itemUsed', slot: 0, id: 'ITM_trip_candy' });
    assert.deepEqual(firstEvent(r.events, 'trip'), { t: 'trip', value: 0, delta: -3 });
    assert.deepEqual(r.state.items, [null, null, null]);
    assertRejected(dispatch(C, r.state, { type: 'useItem', slot: 0 }), r.state, 'noItem');
  });

  test('선택 대기: choiceRequest{flip,[k1]} → pending, 다른 행동 pendingChoice, 잘못된 index badChoice', () => {
    const s = mod(toss(deal(JABS), 'k1', T).state, (x) => { x.items = ['ITM_mirror_candy', null, null]; });
    const r = run(s, { type: 'useItem', slot: 0 });
    assert.deepEqual(firstEvent(r.events, 'choiceRequest'), { t: 'choiceRequest', kind: 'flip', options: ['k1'] });
    const p = r.state;
    assert.equal(p.pending.kind, 'flip');
    assert.deepEqual(p.pending.options, ['k1']);
    assertJsonRoundTrip(p);
    assert.deepEqual(legalActions(C, p), [{ type: 'choose', index: 0 }, { type: 'choose', skip: true }]);
    assertRejected(dispatch(C, p, { type: 'toss', inst: 'k2' }), p, 'pendingChoice');
    assertRejected(dispatch(C, p, { type: 'cashout' }), p, 'pendingChoice');
    assertRejected(dispatch(C, p, { type: 'choose', index: 3 }), p, 'badChoice');
  });

  test('choose → choiceMade{kind,inst} → flip{k1,T,H}, pending·queue 해소', () => {
    const s = mod(toss(deal(JABS), 'k1', T).state, (x) => { x.items = ['ITM_mirror_candy', null, null]; });
    const p = run(s, { type: 'useItem', slot: 0 }).state;
    const r = run(p, { type: 'choose', index: 0 });
    assertOrder(r.events, [(e) => e.t === 'choiceMade' && e.kind === 'flip' && e.inst === 'k1', (e) => e.t === 'flip' && e.inst === 'k1' && e.from === 'T' && e.to === 'H']);
    assert.equal(r.state.pending, null);
    assert.deepEqual(r.state.queue, []);
    assert.equal(r.state.table[0].face, 'H');
  });

  test('choose{skip:true} → choiceSkipped, 테이블 불변, pending 해소 (건너뛰기는 항상 합법)', () => {
    const s = mod(toss(deal(JABS), 'k1', T).state, (x) => { x.items = ['ITM_mirror_candy', null, null]; });
    const p = run(s, { type: 'useItem', slot: 0 }).state;
    const r = run(p, { type: 'choose', skip: true });
    assert.deepEqual(firstEvent(r.events, 'choiceSkipped'), { t: 'choiceSkipped', kind: 'flip' });
    assert.equal(r.state.pending, null);
    assert.deepEqual(r.state.queue, []);
    assert.equal(r.state.table[0].face, 'T');
    assert.ok(legalActions(C, r.state).some((a) => a.type === 'cashout'));
  });

  test('회귀: 자기 자신만 선택 가능한 flip choose(UNC_blink 류)는 pending 없이 자동 해소', () => {
    const r = toss(deal(['UNC_selfblink', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']), 'k1', H);
    assert.equal(r.state.pending, null);
    like(firstEvent(r.events, 'fizzle'), { op: 'flip', reason: 'selfOnly' }, 'selfOnly');
    // 다른 코인이 테이블에 있으면 정상적으로 선택 대기 + 건너뛰기 가능
    const r2 = toss(r.state, 'k2', T);
    assert.equal(r2.state.pending, null);
  });

  test('회귀: 테이블에 자신 외 코인이 있으면 pending, skip 으로 빠져나옴', () => {
    const base = toss(deal(['BAS_jab', 'UNC_selfblink', 'BAS_jab', 'BAS_jab', 'BAS_jab']), 'k1', H);
    const r = toss(base.state, 'k2', H);
    assert.deepEqual(r.state.pending.options.slice().sort(), ['k1', 'k2']);
    assert.ok(legalActions(C, r.state).some((a) => a.type === 'choose' && a.skip));
    const out = run(r.state, { type: 'choose', skip: true });
    assert.equal(out.state.pending, null);
  });

  test('pending 없을 때 choose → noPending', () => {
    const s = deal(JABS);
    assertRejected(dispatch(C, s, { type: 'choose', index: 0 }), s, 'noPending');
  });

  test('useRelic: relicUsed{id,uses 1} + choiceRequest, 두 번째 relicUsedUp, manual 없는 유물 noManual', () => {
    const s = toss(deal(JABS, { relics: ['REL_test_glove', 'REL_insurance'] }), 'k1', T).state;
    const r = run(s, { type: 'useRelic', relicId: 'REL_test_glove' });
    assert.deepEqual(firstEvent(r.events, 'relicUsed'), { t: 'relicUsed', id: 'REL_test_glove', uses: 1 });
    like(firstEvent(r.events, 'choiceRequest'), { kind: 'flip', options: ['k1'] }, 'choiceRequest');
    const after = run(r.state, { type: 'choose', index: 0 }).state;
    assert.equal(after.relicUses.REL_test_glove, 1);
    assertRejected(dispatch(C, after, { type: 'useRelic', relicId: 'REL_test_glove' }), after, 'relicUsedUp');
    assertRejected(dispatch(C, after, { type: 'useRelic', relicId: 'REL_insurance' }), after, 'noManual');
  });
});

// =============================================================================================
describe('이벤트 표 적합성 계약 §8.12 "표의 필드는 항상 존재"', () => {
  test('긴 무작위 전투(여러 시드)의 모든 이벤트도 수집', () => {
    for (const seed of [5, 6, 8]) {
      let { state: s } = create({
        seed, pouch: makePouch(['BAS_jab', 'BAS_shell', 'BAS_penny', 'UNC_mirror', 'COM_cloner', 'RAR_third_eye', 'COM_medic', 'BAS_jab', 'COM_ghost', 'COM_minter']),
        enemies: ['EN_drip_bat', 'EN_slime_slot'], relics: ['REL_insurance'], items: ['ITM_trip_candy', 'ITM_mirror_candy', null],
      });
      for (let step = 0; step < 120 && s.phase !== 'over'; step++) {
        const la = legalActions(C, s);
        s = run(s, la[(step * 17 + seed) % la.length]).state;
      }
    }
    assert.ok(ALL.length > 100);
  });

  test('수집한 모든 이벤트: t 가 표에 있고, 표의 필드가 전부 존재(undefined 아님), 열거값 범위, JSON 직렬화', () => {
    assert.ok(ALL.length > 0);
    const seen = new Set();
    for (const ev of ALL) {
      assert.equal(typeof ev.t, 'string');
      assert.ok(Object.hasOwn(FIELDS, ev.t), `표에 없는 이벤트 t=${ev.t}`);
      seen.add(ev.t);
      for (const k of FIELDS[ev.t]) {
        assert.ok(k in ev, `${ev.t}.${k} 없음: ${JSON.stringify(ev)}`);
        assert.notEqual(ev[k], undefined, `${ev.t}.${k} undefined`);
      }
      for (const [k, allowed] of Object.entries(ENUMS[ev.t] || {})) {
        assert.ok(allowed.includes(ev[k]), `${ev.t}.${k}=${ev[k]} 열거 밖`);
      }
      for (const v of Object.values(ev)) assert.notEqual(v, undefined);
    }
    assertJsonRoundTrip(ALL);
    // 이 파일이 실제로 다룬 이벤트 종류(표의 대부분)
    for (const t of ['battleStart', 'turnStart', 'turnEnd', 'shuffle', 'draw', 'drawStop', 'toss', 'bustCheck', 'bust', 'bustCancelled', 'streak',
      'flip', 'retoss', 'clone', 'vision', 'fizzle', 'mojo', 'luck', 'trip', 'calls', 'cashoutStart', 'payout', 'cashoutEnd', 'damage', 'block',
      'blockReset', 'heal', 'status', 'statusBlocked', 'coinMoved', 'coinAdded', 'choiceRequest', 'choiceMade', 'choiceSkipped', 'trigger', 'itemUsed', 'relicUsed',
      'intent', 'enemyMove', 'stunned', 'phase', 'summon', 'summonFailed', 'death', 'gold', 'rejected', 'victory', 'defeat']) {
      assert.ok(seen.has(t), `이벤트 ${t} 가 한 번도 나오지 않았다`);
    }
  });
});
