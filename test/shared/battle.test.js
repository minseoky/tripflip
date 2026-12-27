// battle.js — 전투 엔진 상태 머신 테스트 (Q3, TDD). 정본: RULES §2~§13.2, 계약서 §8.
// 이벤트 시퀀스·필드는 battle_events.test.js, RULES §15 경계 사례 1:1 은 battle_edge.test.js 담당.
// 기대값은 손으로 계산해 주석에 식을 남긴다. 정확한 난수 결과는 rngStateFor(실제 mulberry32 상태)로만 고정한다.
import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';
import {
  createBattle, dispatch, legalActions, canToss, tossOdds, foresightPreview, cashoutPreview, intentView,
  battleResult, createBattleSession,
} from '../../src/shared/battle.js';
import {
  fixtureContent, makePouch, makeSetup, rngStateFor, mulberryNext, assertNotMutated, assertJsonRoundTrip,
  assertRejected, assertDeterministic, eventsOf, firstEvent, checkBattleInvariants, hashState, stableStringify,
  loadFixtureJson,
} from '../helpers/index.js';

// ---------------------------------------------------------------------------------------------
// 픽스처 확장(테스트 전용 코인·적·유물). GDD §4.3 예시 턴의 코인은 GDD §7 표 수치 그대로, ID 만 공용 접두로.
// ---------------------------------------------------------------------------------------------
const RAR = { COM: 'common', UNC: 'uncommon' };
const coin = (id, cost, heads, H, T, extra = {}) => ({
  id, name: id, rarity: RAR[id.slice(0, 3)], species: null, cost, heads, edge: 2, trip: 1, tags: ['strike'],
  faces: { H: { ...H, text: 'h' }, T: { ...T, text: 't' } }, art: 'coin_test', ...extra,
});
const dmg = (n, x = {}) => ({ op: 'damage', n, ...x });
const EXTRA_COINS = [
  coin('COM_fortune_dart', 1, 60, { payout: [dmg(7)] }, { payout: [dmg(2)] }), // GLM_fortune_dart 1/60
  coin('COM_spore_bomb', 1, 40, { instant: [{ op: 'trip', n: 1 }], payout: [dmg(11)] },
    { instant: [{ op: 'trip', n: -1 }], payout: [dmg(2)] }, { tags: ['strike', 'trip'] }), // MOG_spore_bomb 1/40
  coin('COM_mushroom_drum', 2, 50, { payout: [dmg(4, { times: 3 })] }, { payout: [{ op: 'block', n: 5 }] }), // 2/50
  coin('COM_shade_blade', 1, 50, { payout: [dmg(2)] }, { payout: [dmg(8)] }), // NUL_shade_blade 1/50
  coin('COM_inverse_coin', 1, 50, { instant: [{ op: 'luck', n: -10 }] },
    { instant: [{ op: 'luck', n: -10 }, { op: 'draw', n: 1 }] }, { tags: ['luck'] }), // NUL_inverse_coin 1/50
  coin('UNC_void_drum', 2, 50, { payout: [{ op: 'block', n: 5 }] }, {
    payout: [{ op: 'if', cond: { pattern: 'TTT' }, then: [dmg(12, { target: 'allEnemies' })], else: [dmg(4)] }],
  }, { tags: ['strike', 'combo'] }), // DATA_SCHEMA §4.1
  coin('COM_double_tap', 1, 50, { payout: [dmg(3), dmg(3)] }, { payout: [dmg(3), dmg(3)] }),
  coin('COM_free_flick', 0, 50, { payout: [dmg(1)] }, { payout: [dmg(1)] }),
  coin('COM_ghost', 1, 50, { payout: [dmg(1)] }, { payout: [dmg(1)] }, { vanish: true }),
  coin('COM_keeper', 1, 50, { payout: [dmg(1)] }, { payout: [dmg(1)] }, { retain: true }),
  coin('COM_cloner', 1, 50, { instant: [{ op: 'clone', target: 'last' }], payout: [dmg(2)] }, { payout: [dmg(2)] }),
  coin('COM_medic', 1, 50, { payout: [{ op: 'heal', n: 4 }] }, { payout: [{ op: 'gold', n: 5 }] }, { tags: ['guard'] }),
  coin('COM_stunner', 1, 50, { payout: [{ op: 'apply', status: 'stun', n: 1 }] }, { payout: [{ op: 'apply', status: 'stun', n: 1 }] }),
];
const enemy = (id, kind, hp, moves, order) => ({
  id, name: id, kind, act: 1, hp, size: kind, moves, ai: { type: 'sequence', moves: order, loop: true }, art: 'alien_test',
});
const EXTRA_ENEMIES = [
  enemy('EL_test_cactus', 'elite', 60, { spike: { name: 's', effects: [dmg(12, { target: 'player' })] } }, ['spike']),
  enemy('EN_test_bishop', 'normal', 90, {
    smite: { name: 's', effects: [{ op: 'apply', status: 'glitch', n: 2, target: 'player' }] },
  }, ['smite']),
  enemy('EN_test_striker', 'normal', 40, { flurry: { name: 'f', effects: [dmg(2, { times: 3, target: 'player' })] } }, ['flurry']),
  enemy('EN_test_caller', 'normal', 30, { call: { name: 'c', effects: [{ op: 'summon', enemy: 'EN_slime_slot' }] } }, ['call']),
];
const EXTRA_RELICS = [
  { id: 'REL_test_null', name: 'n', kind: 'common', text: 't', art: 'relic_test',
    triggers: [{ on: 'tossed', filter: { face: 'T' }, perTurn: 2, effects: [{ op: 'trip', n: -1 }] }] }, // 눌 패시브와 같은 정의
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
// 헬퍼
// ---------------------------------------------------------------------------------------------
const RS = new Map();
function rs(percents) {
  const k = percents.join(',');
  if (!RS.has(k)) RS.set(k, rngStateFor(percents));
  return RS.get(k);
}
function adv(state, n) {
  let s = state;
  for (let i = 0; i < n; i++) s = mulberryNext(s).state;
  return s;
}
// 면 고정용 (pH 5~95, pE 0~50 범위에서 항상 그 면): H = r1 50·r2 0, T = r1 50·r2 99, E = r1 0.
const H = [50, 0];
const T = [50, 99];
const E = [0];
const NOBUST = [99];
const BUST = [0];

const mod = (s, f) => {
  const c = structuredClone(s);
  f(c);
  return c;
};
function start(over = {}) {
  return createBattle(C, makeSetup(over)).state;
}
function arrange(state, { hand, draw = [], discard = [] }) {
  const s = structuredClone(state);
  const all = new Map();
  for (const p of ['hand', 'drawPile', 'discardPile', 'vanishPile']) for (const c of s[p]) all.set(c.inst, c);
  const take = (list) => list.map((i) => {
    const c = all.get(i);
    if (!c) throw new Error(`arrange: ${i} 없음`);
    all.delete(i);
    return c;
  });
  s.hand = take(hand);
  s.drawPile = take(draw);
  s.discardPile = take(discard);
  if (all.size) throw new Error(`arrange: 배치 안 된 코인 ${[...all.keys()]}`);
  return s;
}
// ids 로 주머니를 만들고 손 = k1..k5(또는 piles.hand), 드로우 더미 = 나머지(끝이 맨 위).
function deal(ids, over = {}, piles = {}, pouchOpts = {}) {
  const pouch = makePouch(ids, pouchOpts);
  const state = start({ pouch, ...over });
  const insts = pouch.map((c) => c.inst);
  const discard = piles.discard ?? [];
  const hand = piles.hand ?? insts.slice(0, Math.min(5, insts.length));
  const draw = piles.draw ?? insts.filter((i) => !hand.includes(i) && !discard.includes(i));
  return arrange(state, { hand, draw, discard });
}
function run(state, action) {
  const r = dispatch(C, state, action);
  assert.ok(Array.isArray(r.events), 'events 배열');
  if (r.events[0] && r.events[0].t === 'rejected') assert.fail(`거부됨: ${JSON.stringify(r.events[0])}`);
  return r;
}
// 면(또는 퍼센트 열)과 버스트 난수를 고정해 토스.
function toss(state, inst, face, opts = {}) {
  const s = structuredClone(state);
  if (face) s.rng.toss = rs(face);
  if (opts.bust) s.rng.bust = rs(opts.bust);
  const a = { type: opts.type ?? 'toss', inst };
  if (opts.call) a.call = opts.call;
  if (opts.target) a.target = opts.target;
  return run(s, a);
}
const cashout = (s) => run(s, { type: 'cashout' });
const insts = (pile) => pile.map((c) => c.inst);
const noErr = (s, extra) => assert.deepEqual(checkBattleInvariants(s, extra), []);
const enemyDamage = (events) => eventsOf(events, 'damage').filter((e) => e.source === 'player' && e.target !== 'player');

// =============================================================================================
describe('전투 생성 RULES §2 / 계약 §8.1~8.3', () => {
  test('§8.3 생성 직후: v·kind·turn 1·phase toss·outcome/result/pending null·queue []', () => {
    const { state, events } = createBattle(C, makeSetup());
    assert.ok(Array.isArray(events));
    assert.equal(state.v, 1);
    assert.equal(state.kind, 'normal');
    assert.equal(state.turn, 1);
    assert.equal(state.phase, 'toss');
    assert.equal(state.outcome, null);
    assert.equal(state.result, null);
    assert.equal(state.pending, null);
    assert.deepEqual(state.queue, []);
    assert.deepEqual(state.table, []);
    assert.equal(state.rewind, null);
  });

  test('§2-2/§3.1 플레이어 초기값(종족 없음: 행운 0·safe 4·콜 1·모조 3)', () => {
    const p = start().player;
    assert.deepEqual(
      { hp: p.hp, maxHp: p.maxHp, block: p.block, mojo: p.mojo, luck: p.luck, luckBase: p.luckBase, trip: p.trip, tripSafe: p.tripSafe,
        callsLeft: p.callsLeft, statuses: p.statuses, visions: p.visions, foresight: p.foresight, vibeShield: p.vibeShield, alive: p.alive },
      { hp: 70, maxHp: 70, block: 0, mojo: 3, luck: 0, luckBase: 0, trip: 0, tripSafe: 4, callsLeft: 1, statuses: {}, visions: [], foresight: 0,
        vibeShield: 0, alive: true },
    );
  });

  test('§2-1/§2-5 적 생성: e0·slot 0·HP 24·첫 의도 chip(sequence)·spawnedTurn 0', () => {
    const e = start().enemies[0];
    assert.equal(e.instId, 'e0');
    assert.equal(e.id, 'EN_slime_slot');
    assert.equal(e.slot, 0);
    assert.equal(e.hp, 24);
    assert.equal(e.maxHp, 24);
    assert.equal(e.block, 0);
    assert.deepEqual(e.statuses, {});
    assert.deepEqual(e.intent, { move: 'chip' });
    assert.deepEqual(e.aiState, { i: 0 });
    assert.equal(e.alive, true);
    assert.equal(e.spawnedTurn, 0);
  });

  test('§3.1-7 턴 1 드로우 5: 주머니 5장 전부 손, 더미 코인 모양 {inst,id,up,merged,temp:false}', () => {
    const s = start();
    assert.equal(s.hand.length, 5);
    assert.equal(s.drawPile.length, 0);
    assert.deepEqual(insts(s.hand).sort(), ['k1', 'k2', 'k3', 'k4', 'k5']);
    for (const c of s.hand) assert.deepEqual(c, { inst: c.inst, id: 'BAS_jab', up: { H: 0, T: 0 }, merged: false, temp: false });
    noErr(s, { pouchInsts: ['k1', 'k2', 'k3', 'k4', 'k5'] });
  });

  test('§6.5 setup.seed 12345 → rng.toss/bust = deriveSeed(12345, name)(턴 1 까지 토스 없음)', () => {
    const v = loadFixtureJson('rng_vectors').streams12345;
    const s = start();
    assert.equal(s.rng.toss, v.toss);
    assert.equal(s.rng.bust, v.bust);
    assert.ok(Number.isInteger(s.rng.combat));
  });

  test('§8.2 seed 를 10진 문자열로 줘도 같은 상태', () => {
    assert.deepEqual(start({ seed: '12345' }), start({ seed: 12345 }));
  });

  test('§8.2 setup.rng 가 있으면 그 스트림 상태를 그대로 쓴다', () => {
    const s = start({ seed: null, rng: { toss: 11, bust: 22, combat: 33 } });
    assert.equal(s.rng.toss, 11);
    assert.equal(s.rng.bust, 22);
  });

  test('§4.3 초기 셔플 = rng.combat Fisher–Yates, 드로우는 끝(pop): combat 12345 정본 벡터', () => {
    // shuffle_12345.first = createRng(12345).shuffle([0..9]) → drawPile 순서. 5장 pop → 손 = 끝에서부터.
    const ids = Array.from({ length: 10 }, () => 'BAS_jab');
    const vec = loadFixtureJson('shuffle_12345').first; // [6,4,8,0,1,7,5,3,2,9]
    const s = start({ pouch: makePouch(ids), rng: { toss: 1, bust: 2, combat: 12345 } });
    const shuffled = vec.map((i) => `k${i + 1}`);
    assert.deepEqual(insts(s.hand), shuffled.slice(5).reverse()); // [k10,k3,k4,k6,k8]
    assert.deepEqual(insts(s.drawPile), shuffled.slice(0, 5)); // [k7,k5,k9,k1,k2]
  });

  test('§8.2 seed·rng 둘 다 없으면 BAD_ARG', () => {
    assert.throws(() => createBattle(C, makeSetup({ seed: undefined, rng: null })), { code: 'BAD_ARG' });
  });

  test('§8.2 모르는 적 ID → UNKNOWN_ID, 주머니 inst 중복 → BAD_ARG', () => {
    assert.throws(() => createBattle(C, makeSetup({ enemies: ['EN_nope'] })), { code: 'UNKNOWN_ID' });
    const pouch = makePouch(['BAS_jab', 'BAS_jab']);
    pouch[1].inst = 'k1';
    assert.throws(() => createBattle(C, makeSetup({ pouch })), { code: 'BAD_ARG' });
  });

  test('§8.2 적 4명 이상은 BAD_ARG(1~3)', () => {
    assert.throws(() => createBattle(C, makeSetup({ enemies: ['EN_slime_slot', 'EN_slime_slot', 'EN_slime_slot', 'EN_slime_slot'] })), { code: 'BAD_ARG' });
  });

  test('§8.2 items: 짧으면 null 채움(슬롯 3), 길면 BAD_ARG', () => {
    assert.deepEqual(start({ items: [] }).items, [null, null, null]);
    assert.deepEqual(start({ items: ['ITM_trip_candy'] }).items, ['ITM_trip_candy', null, null]);
    assert.throws(() => createBattle(C, makeSetup({ items: [null, null, null, null] })), { code: 'BAD_ARG' });
  });

  test('§8.2 주머니 0장 허용: 손·더미 비고 정산만 가능', () => {
    const s = start({ pouch: [] });
    assert.deepEqual(s.hand, []);
    assert.deepEqual(legalActions(C, s), [{ type: 'cashout' }]);
  });

  test('§2-1 적 3명: e0·e1·e2, slot 0·1·2', () => {
    const s = start({ enemies: ['EN_slime_slot', 'EN_drip_bat', 'EN_slime_slot'] });
    assert.deepEqual(s.enemies.map((e) => [e.instId, e.slot, e.id]), [['e0', 0, 'EN_slime_slot'], ['e1', 1, 'EN_drip_bat'], ['e2', 2, 'EN_slime_slot']]);
    noErr(s);
  });

  test('§2-2/§8.3 luckBase = clamp(modifiers.luckBase, −60, 60), 턴 행운 = luckBase + luckPerTurn', () => {
    const a = start({ extraModifiers: [{ luckBase: 10, luckPerTurn: 5 }] }).player;
    assert.equal(a.luckBase, 10);
    assert.equal(a.luck, 15);
    const b = start({ extraModifiers: [{ luckBase: 80 }] }).player;
    assert.equal(b.luckBase, 60);
    assert.equal(b.luck, 60);
  });

  test('§8.2 speciesId SP_glim → 종족 수정자(luckBase 10·calls 1): 행운 10·콜 2', () => {
    const p = start({ speciesId: 'SP_glim' }).player;
    assert.equal(p.luck, 10);
    assert.equal(p.callsLeft, 2);
  });

  test('§3.1-3 유물 수정자(모조 단지: mojoPerTurn 1·tripSafe −1) → 모조 4·tripSafe 3', () => {
    const p = start({ relics: ['REL_mojo_jar'] }).player;
    assert.equal(p.mojo, 4);
    assert.equal(p.tripSafe, 3);
  });

  test('§3.1-3/-7 firstTurnMojo·firstTurnDraw 는 턴 1 만', () => {
    const ids = Array.from({ length: 12 }, () => 'BAS_jab');
    const s1 = start({ pouch: makePouch(ids), extraModifiers: [{ firstTurnMojo: 1, firstTurnDraw: 1 }] });
    assert.equal(s1.player.mojo, 4);
    assert.equal(s1.hand.length, 6);
    const s2 = cashout(s1).state;
    assert.equal(s2.turn, 2);
    assert.equal(s2.player.mojo, 3);
    assert.equal(s2.hand.length, 5);
  });

  test('§2-4 유물 combatStart(행운 안테나) → 축복 1', () => {
    assert.deepEqual(start({ relics: ['REL_lucky_antenna'] }).player.statuses, { blessed: 1 });
  });

  test('§8.2 playerStatus → 시작 상태, enemyScale hpPct·strength 적용', () => {
    const s = start({ playerStatus: { chill: 2 }, enemyScale: { hpPct: 150, bossHpPct: 100, bossDmgPct: 100, strength: 2, houseHp: null, sealRelic: false } });
    assert.deepEqual(s.player.statuses, { chill: 2 });
    assert.equal(s.enemies[0].maxHp, 36); // floor(24×150/100)
    assert.equal(s.enemies[0].hp, 36);
    assert.equal(s.enemies[0].statuses.strength, 2);
  });

  test('§0.4/§0.5 결정론·입력 불변·JSON 직렬화(여러 시드에서 불변 조건)', () => {
    const setup = makeSetup({ enemies: ['EN_slime_slot', 'EN_drip_bat'] });
    const res = assertNotMutated(setup, (x) => createBattle(C, x));
    assertJsonRoundTrip(res.state);
    assertJsonRoundTrip(res.events);
    assertDeterministic(() => createBattle(C, makeSetup({ enemies: ['EN_slime_slot', 'EN_drip_bat'] })));
    for (const seed of [1, 2, 3, 99, 4242, 77777]) {
      const s = createBattle(C, makeSetup({ seed, pouch: makePouch(['BAS_jab', 'BAS_shell', 'BAS_penny', 'BAS_jab', 'BAS_shell', 'BAS_jab', 'BAS_penny']), enemies: ['EN_drip_bat', 'EN_slime_slot'] })).state;
      noErr(s, { pouchInsts: ['k1', 'k2', 'k3', 'k4', 'k5', 'k6', 'k7'] });
      assert.equal(s.hand.length, 5);
    }
  });
});

// =============================================================================================
describe('플레이어 턴 시작·종료 RULES §3.1 / §3.6', () => {
  test('§3.1-1 다음 턴: turn 2·trip 0·table []·모조 3·콜 1 복구', () => {
    let s = deal(['BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab'], {}, {});
    s = toss(s, 'k1', H, { call: 'H' }).state;
    s = cashout(s).state;
    assert.equal(s.turn, 2);
    assert.equal(s.phase, 'toss');
    assert.equal(s.player.trip, 0);
    assert.deepEqual(s.table, []);
    assert.equal(s.player.mojo, 3);
    assert.equal(s.player.callsLeft, 1);
  });

  test('§3.1-2 방어도 리셋: 기본 0, keepBlockPct 50 이면 floor(남은 방어 × 50/100)', () => {
    // 방어 20 → 칩 7 흡수 → 13 → 턴 시작: 0 / floor(13×50/100)=6
    const a = cashout(mod(start(), (s) => { s.player.block = 20; })).state;
    assert.equal(a.player.block, 0);
    assert.equal(a.player.hp, 70);
    const b = cashout(mod(start({ extraModifiers: [{ keepBlockPct: 50 }] }), (s) => { s.player.block = 20; })).state;
    assert.equal(b.player.block, 6);
  });

  test('§3.1-4 행운은 턴마다 luckBase(+luckPerTurn) 로 리셋', () => {
    const a = cashout(mod(start(), (s) => { s.player.luck = 30; })).state;
    assert.equal(a.player.luck, 0);
    const b = cashout(mod(start({ extraModifiers: [{ luckBase: 10, luckPerTurn: 5 }] }), (s) => { s.player.luck = -40; })).state;
    assert.equal(b.player.luck, 15);
  });

  test('§3.1-5/§5.6 플레이어 용해 틱: 턴 시작 hp −melt(방어 무시) 후 melt −1', () => {
    // 칩 7 → 63, 턴 2 시작 용해 3 → 60, 용해 2
    const s = cashout(mod(start(), (x) => { x.player.statuses = { melt: 3 }; })).state;
    assert.equal(s.player.hp, 60);
    assert.equal(s.player.statuses.melt, 2);
  });

  test('§3.1-7/§5.15 혼미 2 → 다음 턴 드로우 3, 혼미 제거', () => {
    const ids = Array.from({ length: 10 }, () => 'BAS_jab');
    const s = cashout(mod(start({ pouch: makePouch(ids) }), (x) => { x.player.statuses = { dazed: 2 }; })).state;
    assert.equal(s.hand.length, 3);
    assert.equal(s.player.statuses.dazed, undefined);
  });

  test('§3.6-2/§4.1 손 버림은 손 순서 유지, 다음 드로우는 drawPile 끝부터', () => {
    const ids = Array.from({ length: 10 }, () => 'BAS_jab');
    const s1 = start({ pouch: makePouch(ids) });
    const s2 = cashout(s1).state;
    assert.deepEqual(insts(s2.discardPile), insts(s1.hand));
    assert.deepEqual(insts(s2.hand), insts(s1.drawPile).reverse());
    assert.deepEqual(s2.drawPile, []);
  });

  test('§4.2 드로우 더미가 비면 버림 더미를 리셔플해 드로우(소멸 더미 제외)', () => {
    const s2 = cashout(start()).state; // 턴 1 손 5장 버림 → 턴 2 리셔플 후 5장
    assert.equal(s2.hand.length, 5);
    assert.deepEqual(s2.discardPile, []);
    noErr(s2, { pouchInsts: ['k1', 'k2', 'k3', 'k4', 'k5'] });
  });

  test('§3.6-4 플레이어 상태 감소: weak·vulnerable·frail·blessed·jinx·glitch·chill·hype·tilt −1, hex·힘·민첩 유지', () => {
    const s = cashout(mod(start(), (x) => {
      x.player.statuses = { weak: 2, vulnerable: 1, frail: 1, blessed: 2, jinx: 1, glitch: 1, chill: 1, hype: 1, tilt: 1, hex: 2, strength: 3, dexterity: 1 };
    })).state;
    assert.deepEqual(s.player.statuses, { weak: 1, blessed: 1, hex: 2, strength: 3, dexterity: 1 });
  });

  test('§3.6-3/§5.8 재생: 턴 종료 hp +regen 후 regen −1 (적 공격 전)', () => {
    // 50 + 3 = 53 → 칩 7 → 46
    const s = cashout(mod(start(), (x) => { x.player.hp = 50; x.player.statuses = { regen: 3 }; })).state;
    assert.equal(s.player.hp, 46);
    assert.equal(s.player.statuses.regen, 2);
  });

  test('§5.17 냉정은 토스마다 줄지 않고 턴 종료에 −1', () => {
    let s = deal(['BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab'], { playerStatus: { chill: 2 } });
    s = toss(s, 'k1', H).state;
    s = toss(s, 'k2', T).state;
    assert.equal(s.player.statuses.chill, 2);
    assert.equal(s.player.trip, 0); // max(0, 1 − 1) × 2
    s = cashout(s).state;
    assert.equal(s.player.statuses.chill, 1);
  });

  test('§3.6/계약 §8.6 lastTurn = 직전 턴 turnStats, turnStats 는 0 으로', () => {
    let s = deal(['BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']);
    s = toss(s, 'k1', H).state;
    s = toss(s, 'k2', T).state;
    s = toss(s, 'k3', E).state;
    s = cashout(s).state;
    assert.deepEqual(s.lastTurn, { busts: 0, tosses: 3, heads: 1, tails: 1, edges: 1 });
    assert.deepEqual(s.turnStats, { busts: 0, tosses: 0, heads: 0, tails: 0, edges: 0 });
  });
});

// =============================================================================================
describe('토스 절차 RULES §3.3 / §6', () => {
  test('§3.3-1~3 모조 토스: 모조 −cost, 손에서 테이블 끝으로, 테이블 코인 필드', () => {
    const s0 = deal(['BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']);
    const s = toss(s0, 'k2', H).state;
    assert.equal(s.player.mojo, 2);
    assert.deepEqual(insts(s.hand), ['k1', 'k3', 'k4', 'k5']);
    assert.equal(s.table.length, 1);
    const c = s.table[0];
    assert.deepEqual(
      { inst: c.inst, id: c.id, up: c.up, merged: c.merged, temp: c.temp, face: c.face, called: c.called, hit: c.hit, miss: c.miss, pushed: c.pushed,
        bonus: c.bonus, streakAt: c.streakAt, target: c.target },
      { inst: 'k2', id: 'BAS_jab', up: { H: 0, T: 0 }, merged: false, temp: false, face: 'H', called: null, hit: null, miss: false, pushed: false,
        bonus: 0, streakAt: 1, target: 'e0' },
    );
    assert.ok(Number.isInteger(c.order));
    noErr(s, { pouchInsts: ['k1', 'k2', 'k3', 'k4', 'k5'] });
  });

  test('§6.3 착지 H/T 는 rng.toss 2개, E 는 1개 소비', () => {
    const s0 = deal(['BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']);
    const h = toss(s0, 'k1', H).state;
    assert.equal(h.table[0].face, 'H');
    assert.equal(h.rng.toss, adv(rs(H), 2));
    const t = toss(s0, 'k1', T).state;
    assert.equal(t.table[0].face, 'T');
    assert.equal(t.rng.toss, adv(rs(T), 2));
    const e = toss(s0, 'k1', E).state;
    assert.equal(e.table[0].face, 'E');
    assert.equal(e.rng.toss, adv(rs(E), 1));
  });

  test('§3.3-3 통계: stats·turnStats 의 tosses·heads·tails·edges', () => {
    let s = deal(['BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']);
    s = toss(s, 'k1', H).state;
    s = toss(s, 'k2', T).state;
    s = toss(s, 'k3', E).state;
    assert.deepEqual([s.stats.tosses, s.stats.heads, s.stats.tails, s.stats.edges], [3, 1, 1, 1]);
    assert.deepEqual(s.turnStats, { busts: 0, tosses: 3, heads: 1, tails: 1, edges: 1 });
  });

  test('§3.3-5 모조 토스 3회: trip 1·2·3, 판정 없음(rng.bust 불변)', () => {
    let s = deal(['BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']);
    const bust0 = s.rng.bust;
    const trips = [];
    for (const [k, f] of [['k1', H], ['k2', T], ['k3', H]]) {
      s = toss(s, k, f).state;
      trips.push(s.player.trip);
    }
    assert.deepEqual(trips, [1, 2, 3]);
    assert.equal(s.rng.bust, bust0);
    assert.equal(s.stats.maxTrip, 3);
  });

  test('§20 #7 order 는 증가하는 전투 카운터(같은 턴 토스 순서대로 증가)', () => {
    let s = deal(['BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']);
    s = toss(s, 'k1', H).state;
    s = toss(s, 'k2', T).state;
    s = toss(s, 'k3', H).state;
    const o = s.table.map((c) => c.order);
    assert.ok(o[0] < o[1] && o[1] < o[2], `order ${o}`);
  });

  test('§20 #8 toss target 지정: 테이블 코인 target, 정산 피해는 그 적에게', () => {
    let s = deal(['BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab'], { enemies: ['EN_slime_slot', 'EN_slime_slot'] });
    s = toss(s, 'k1', H, { target: 'e1' }).state;
    assert.equal(s.table[0].target, 'e1');
    s = cashout(s).state;
    assert.equal(s.enemies[0].hp, 24);
    assert.equal(s.enemies[1].hp, 18); // floor(6×11/10)=6
  });

  test('§8.4 거부: notInHand·badTarget(없는 적/죽은 적)·unknownAction — 같은 참조', () => {
    const s = deal(['BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab'], { enemies: ['EN_slime_slot', 'EN_slime_slot'] });
    assertRejected(dispatch(C, s, { type: 'toss', inst: 'k99' }), s, 'notInHand');
    assertRejected(dispatch(C, s, { type: 'toss', inst: 'k1', target: 'e7' }), s, 'badTarget');
    const dead = mod(s, (x) => { x.enemies[0].hp = 0; x.enemies[0].alive = false; x.enemies[0].intent = null; });
    assertRejected(dispatch(C, dead, { type: 'toss', inst: 'k1', target: 'e0' }), dead, 'badTarget');
    assertRejected(dispatch(C, s, { type: 'fly' }), s, 'unknownAction');
  });

  test('§3.3-7 즉시 효과: 행운 페니 H → 행운 +10·드로우 1(모조 0 비용)', () => {
    let s = deal(['BAS_penny', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']);
    s = toss(s, 'k1', H).state;
    assert.equal(s.player.luck, 10);
    assert.equal(s.player.mojo, 3);
    assert.deepEqual(insts(s.hand), ['k2', 'k3', 'k4', 'k5', 'k6']);
    const t = toss(deal(['BAS_penny', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']), 'k1', T).state;
    assert.equal(t.player.luck, 5);
    assert.equal(t.hand.length, 4);
  });

  test('§5.14/§6.3 저주(hex): 굴리지 않고 T, rng.toss 미소비, hex −1(0 이면 키 삭제)', () => {
    const s0 = mod(deal(['BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']), (x) => { x.player.statuses = { hex: 2 }; });
    const r0 = s0.rng.toss;
    const s1 = run(s0, { type: 'toss', inst: 'k1' }).state;
    assert.equal(s1.table[0].face, 'T');
    assert.equal(s1.rng.toss, r0);
    assert.equal(s1.player.statuses.hex, 1);
    const s2 = run(s1, { type: 'toss', inst: 'k2' }).state;
    assert.equal(s2.table[1].face, 'T');
    assert.equal(s2.player.statuses.hex, undefined);
  });

  test('§6.1 행운 30 → pH 80: r2 79 → H, r2 80 → T', () => {
    const s0 = mod(deal(['BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']), (x) => { x.player.luck = 30; });
    assert.equal(toss(s0, 'k1', [50, 79]).state.table[0].face, 'H');
    assert.equal(toss(s0, 'k1', [50, 80]).state.table[0].face, 'T');
  });

  test('§6.1 축복 2 → pH 60(r2 59 H), 징크스 2 → pH 40(r2 40 T)', () => {
    const b = mod(deal(['BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']), (x) => { x.player.statuses = { blessed: 2 }; });
    assert.equal(toss(b, 'k1', [50, 59]).state.table[0].face, 'H');
    const j = mod(deal(['BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']), (x) => { x.player.statuses = { jinx: 2 }; });
    assert.equal(toss(j, 'k1', [50, 40]).state.table[0].face, 'T');
    assert.equal(toss(j, 'k1', [50, 39]).state.table[0].face, 'H');
  });

  test('§6.1 글리치: 행운 무시(행운 40 이어도 pH 50 → r2 50 은 T)', () => {
    const s = mod(deal(['BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']), (x) => { x.player.luck = 40; x.player.statuses = { glitch: 1 }; });
    assert.equal(toss(s, 'k1', [50, 50]).state.table[0].face, 'T');
  });

  test('§6.1/§6.2 수정자 headsBonus 10 → pH 60, edgeBonus 10 → pE 12', () => {
    const a = deal(['BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab'], { extraModifiers: [{ headsBonus: 10 }] });
    assert.equal(toss(a, 'k1', [50, 59]).state.table[0].face, 'H');
    const b = deal(['BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab'], { extraModifiers: [{ edgeBonus: 10 }] });
    assert.equal(toss(b, 'k1', [11]).state.table[0].face, 'E');
    assert.equal(toss(b, 'k1', [12, 0]).state.table[0].face, 'H');
  });

  test('§6.1/§6.2 합성 코인: pH 55·pE 5 (r1 4 → E, r2 54 → H)', () => {
    const s = deal(['BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab'], {}, {}, { merged: [0] });
    assert.equal(toss(s, 'k1', [4]).state.table[0].face, 'E');
    assert.equal(toss(s, 'k1', [5, 54]).state.table[0].face, 'H');
  });
});

// =============================================================================================
describe('푸시 RULES §3.4', () => {
  const three = () => {
    let s = deal(['BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']);
    s = toss(s, 'k1', H).state;
    s = toss(s, 'k2', T).state;
    return toss(s, 'k3', H).state; // 모조 0, trip 3, 손 k4 k5
  };

  test('§3.4 모조 0·손 전부 cost 1 → toss 는 자동 푸시: 모조 0 유지, pushed, trip +2', () => {
    const s0 = three();
    assert.equal(s0.player.mojo, 0);
    const s = toss(s0, 'k4', T, { bust: NOBUST }).state;
    assert.equal(s.player.mojo, 0);
    assert.equal(s.table[3].pushed, true);
    assert.equal(s.player.trip, 5);
  });

  test('§8.2 푸시로 trip 5(safe 4) → pBust 20 판정에 rng.bust 1개 소비', () => {
    const s = toss(three(), 'k4', T, { bust: [20] }).state;
    assert.equal(s.rng.bust, adv(rs([20]), 1));
    assert.equal(s.table.length, 4); // r 20 은 20 미만이 아니므로 버스트 아님
  });

  test('§8.4 push 별칭: 푸시 조건이면 toss 와 같은 결과, 아니면 notPush', () => {
    const s0 = three();
    const a = toss(s0, 'k4', T, { bust: NOBUST });
    const b = toss(s0, 'k4', T, { bust: NOBUST, type: 'push' });
    assert.deepEqual(b.state, a.state);
    const fresh = deal(['BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']);
    assertRejected(dispatch(C, fresh, { type: 'push', inst: 'k1' }), fresh, 'notPush');
  });

  test('§3.4 비용 > 모조인데 0비용 코인이 손에 있으면 noPush(상태 불변)', () => {
    const s = mod(deal(['COM_mushroom_drum', 'COM_free_flick', 'BAS_jab', 'BAS_jab', 'BAS_jab'], {}, { hand: ['k1', 'k2'], discard: ['k3', 'k4', 'k5'] }), (x) => { x.player.mojo = 1; });
    assertRejected(dispatch(C, s, { type: 'toss', inst: 'k1' }), s, 'noPush');
    const ok = run(s, { type: 'toss', inst: 'k2' }).state; // 0비용은 그냥 던진다
    assert.equal(ok.table[0].pushed, false);
  });

  test('§12-1 푸시 토스에도 콜 가능', () => {
    const s = toss(three(), 'k4', H, { call: 'H', bust: NOBUST }).state;
    assert.equal(s.table[3].pushed, true);
    assert.equal(s.table[3].called, 'H');
    assert.equal(s.table[3].hit, true);
  });
});

// =============================================================================================
describe('트립·배드 트립 RULES §8', () => {
  // H T H 로 trip 3(스트릭 보상 없음) 후 손 k4 k5
  const three = (over = {}) => {
    let s = deal(['BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab'], over);
    s = toss(s, 'k1', H).state;
    s = toss(s, 'k2', T).state;
    return toss(s, 'k3', H).state;
  };

  test('§8.4 버스트: 테이블 전부 버림, 자해 = floor(lost × bustDamagePct/100)(방어 무시), trip 0, busts+1', () => {
    // bustDamagePct 200: lost 4 → 자해 8. 방어 10 은 그대로.
    const s0 = mod(three({ extraModifiers: [{ bustDamagePct: 200 }] }), (x) => { x.player.block = 10; });
    const s = toss(s0, 'k4', T, { bust: BUST }).state;
    assert.deepEqual(s.table, []);
    assert.deepEqual(insts(s.discardPile).sort(), ['k1', 'k2', 'k3', 'k4']);
    assert.equal(s.player.hp, 62);
    assert.equal(s.player.block, 10);
    assert.equal(s.player.trip, 0);
    assert.equal(s.stats.busts, 1);
    assert.equal(s.turnStats.busts, 1);
    assert.equal(s.phase, 'toss');
    noErr(s, { pouchInsts: ['k1', 'k2', 'k3', 'k4', 'k5'] });
  });

  test('§8.4-6 버스트 후에도 토스 단계 계속: 트립 0 부터(푸시 +2, 판정 없음)', () => {
    const s1 = toss(three(), 'k4', T, { bust: BUST }).state;
    const bust0 = s1.rng.bust;
    const s2 = toss(s1, 'k5', H).state;
    assert.equal(s2.player.trip, 2);
    assert.equal(s2.rng.bust, bust0);
    assert.equal(s2.table.length, 1);
  });

  test('§8.4-2 버스트한 테이블의 payout 은 지급되지 않는다', () => {
    const s1 = toss(three(), 'k4', T, { bust: BUST }).state;
    const s2 = cashout(s1).state;
    assert.equal(s2.enemies[0].hp, 24);
  });

  test('§8.2 틸트 1 → 유효 safe 3: trip 3 까지 판정 없음, 푸시로 5 → pBust 40(r 40 은 안전)', () => {
    const s0 = three({ playerStatus: { tilt: 1 } });
    assert.equal(s0.rng.bust, start().rng.bust); // trip 1·2·3 ≤ 3: 판정 없음
    const safe = toss(s0, 'k4', T, { bust: [40] }).state;
    assert.equal(safe.table.length, 4);
    const bust = toss(s0, 'k4', T, { bust: [39] }).state;
    assert.equal(bust.table.length, 0);
  });

  test('§8.3/§5.18 정산 배수 = 10 + trip + hype + tripMulBonus', () => {
    // trip 1, hype 2, tripMulBonus 1 → mult 14: floor(6×14/10)=8
    let s = deal(['BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab'], { playerStatus: { hype: 2 }, extraModifiers: [{ tripMulBonus: 1 }] });
    s = toss(s, 'k1', H).state;
    s = cashout(s).state;
    assert.equal(s.enemies[0].hp, 16);
  });
});

// =============================================================================================
describe('정산 RULES §3.5 / §7.1 / 계약 §8.7', () => {
  test('§3.5-3 order 순 payout, 트립 배수 floor(n×(10+trip)/10): H6·T3 trip 2 → 7+3', () => {
    let s = deal(['BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']);
    s = toss(s, 'k1', H).state;
    s = toss(s, 'k2', T).state;
    const r = cashout(s);
    assert.deepEqual(enemyDamage(r.events).map((e) => e.amount), [7, 3]);
    assert.equal(r.state.enemies[0].hp, 14);
  });

  test('§8.3 방어 payout 에는 트립 배수 없음: 껍질 H trip 3 → 방어 6(배수면 7) → 칩 7 → hp 69', () => {
    // 테이블 H T H(껍질 streakAt 1, bonus 0), trip 3. 배수를 잘못 적용하면 floor(6×13/10)=7 → hp 70.
    let s = deal(['BAS_shell', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']);
    s = toss(s, 'k2', H).state;
    s = toss(s, 'k3', T).state;
    s = toss(s, 'k1', H).state;
    assert.equal(s.player.trip, 3);
    assert.equal(cashout(s).state.player.hp, 69);
  });

  test('§3.5-3 첫 수치 보너스는 첫 damage 에만: 연타(3,3) bonus 2 → 5·3', () => {
    // 잽 H, 연타 H(streakAt 2 → bonus 2), trip 2 → 잽 floor(6×12/10)=7, 연타 floor(5×12/10)=6, floor(3×12/10)=3
    let s = deal(['BAS_jab', 'COM_double_tap', 'BAS_jab', 'BAS_jab', 'BAS_jab']);
    s = toss(s, 'k1', H).state;
    s = toss(s, 'k2', H).state;
    assert.equal(s.table[1].bonus, 2);
    const r = cashout(s);
    assert.deepEqual(enemyDamage(r.events).map((e) => e.amount), [7, 6, 3]);
    assert.equal(r.state.enemies[0].hp, 8);
  });

  test('§7.1 다단 피해 4×3 trip 1: 타마다 floor(4×11/10)=4, 적 방어 5 는 타마다 소모', () => {
    let s = deal(['COM_mushroom_drum', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']);
    s = toss(s, 'k1', H).state;
    const a = cashout(s);
    assert.equal(enemyDamage(a.events).length, 3);
    assert.equal(a.state.enemies[0].hp, 12);
    // 방어 5: 1타 4 흡수(방어 1) → 2타 1 흡수·3 → 3타 4 → hp 24−7 = 17
    const b = cashout(mod(s, (x) => { x.enemies[0].block = 5; }));
    assert.deepEqual(enemyDamage(b.events).map((e) => e.hpLoss), [0, 3, 4]);
    assert.equal(b.state.enemies[0].hp, 17);
  });

  test('§7.1 힘은 타마다 base 에 가산: 힘 1, 4×3 trip 1 → floor(5×11/10)=5 ×3', () => {
    let s = mod(deal(['COM_mushroom_drum', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']), (x) => { x.player.statuses = { strength: 1 }; });
    s = toss(s, 'k1', H).state;
    assert.equal(cashout(s).state.enemies[0].hp, 9);
  });

  test('§7.1 약화(공격자)·표적(대상): 잽 H trip 1 → 약화 floor(6×3/4)=4, 표적 2 → 6+2=8', () => {
    let w = mod(deal(['BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']), (x) => { x.player.statuses = { weak: 1 }; });
    w = toss(w, 'k1', H).state;
    assert.equal(cashout(w).state.enemies[0].hp, 20);
    let m = mod(deal(['BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']), (x) => { x.enemies[0].statuses = { marked: 2 }; });
    m = toss(m, 'k1', H).state;
    assert.equal(cashout(m).state.enemies[0].hp, 16);
  });

  test('§12-2 콜 빗나간 코인은 payout 건너뜀', () => {
    let s = deal(['BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']);
    s = toss(s, 'k1', T, { call: 'H' }).state;
    assert.equal(cashout(s).state.enemies[0].hp, 24);
  });

  test('§7 heal payout: hp=min(maxHp, hp+n) / gold payout → goldDelta', () => {
    // hp 50 + 4 = 54 → 칩 7 → 47
    let a = mod(deal(['COM_medic', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']), (x) => { x.player.hp = 50; });
    a = toss(a, 'k1', H).state;
    assert.equal(cashout(a).state.player.hp, 47);
    let b = mod(deal(['COM_medic', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']), (x) => { x.player.hp = 68; });
    b = toss(b, 'k1', H).state;
    assert.equal(cashout(b).state.player.hp, 63); // min(70, 72)=70 → 63
    let g = deal(['COM_medic', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']);
    g = toss(g, 'k1', T).state;
    assert.equal(cashout(g).state.goldDelta, 5);
  });

  test('§3.5-6 정산 후 테이블 → 버림 더미, vanish 코인 → 소멸 더미, temp(복제) → 제거', () => {
    let s = deal(['COM_ghost', 'COM_cloner', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']);
    s = toss(s, 'k1', T).state;
    s = toss(s, 'k2', H).state; // 복제 t1 추가
    s = toss(s, 'k3', T).state;
    assert.equal(s.table.length, 4);
    const r = cashout(s).state;
    assert.deepEqual(insts(r.vanishPile), ['k1']);
    const everywhere = [...r.hand, ...r.drawPile, ...r.discardPile, ...r.vanishPile, ...r.table].map((c) => c.inst);
    assert.ok(!everywhere.includes('t1'), 'temp 코인은 제거');
    assert.ok(r.discardPile.some((c) => c.inst === 'k2') || r.hand.some((c) => c.inst === 'k2'));
    noErr(r, { pouchInsts: ['k1', 'k2', 'k3', 'k4', 'k5', 'k6', 'k7', 'k8', 'k9', 'k10'] });
  });

  test('§20 #9 기록된 대상이 정산 중 죽으면 첫 생존 적으로 재지정', () => {
    // e0 hp 5: 1번 잽 H 7(trip 2) → e0 사망, 2번 잽 H bonus 2 → floor(8×12/10)=9 → e1 24 → 15
    let s = mod(deal(['BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab'], { enemies: ['EN_slime_slot', 'EN_slime_slot'] }), (x) => { x.enemies[0].hp = 5; });
    s = toss(s, 'k1', H, { target: 'e0' }).state;
    s = toss(s, 'k2', H, { target: 'e0' }).state;
    const r = cashout(s).state;
    assert.equal(r.enemies[0].alive, false);
    assert.equal(r.enemies[0].hp, 0);
    assert.equal(r.enemies[1].hp, 15);
  });

  test('§9.2/계약 §8.6 앞면 5연속: 스트릭 4 모조 +1·5 콜 +1, 정산 통계(allHeads5·maxCashoutTrip·cashouts)', () => {
    // 1 H(모조 2,t1) 2 H(1,t2,b2) 3 H(0,t3,b2,드로우 없음) 4 푸시 H(t5,b2,모조+1 → 1, pBust 20) 5 모조 H(0,t6,b2,모조+1,콜+1; pBust 40)
    let s = deal(['BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab'], { enemyScale: { hpPct: 1000, bossHpPct: 100, bossDmgPct: 100, strength: 0, houseHp: null, sealRelic: false } });
    s = toss(s, 'k1', H).state;
    s = toss(s, 'k2', H).state;
    s = toss(s, 'k3', H).state;
    assert.equal(s.player.mojo, 0);
    s = toss(s, 'k4', H, { bust: NOBUST }).state;
    assert.equal(s.table[3].pushed, true);
    assert.equal(s.player.mojo, 1);
    s = toss(s, 'k5', H, { bust: NOBUST }).state;
    assert.equal(s.table[4].pushed, false);
    assert.equal(s.player.mojo, 1);
    assert.equal(s.player.callsLeft, 2);
    assert.equal(s.player.trip, 6);
    assert.deepEqual(s.table.map((c) => c.streakAt), [1, 2, 3, 4, 5]);
    assert.deepEqual(s.table.map((c) => c.bonus), [0, 2, 2, 2, 2]);
    assert.equal(s.stats.maxStreak, 5);
    // 정산 mult 16: floor(6×16/10)=9, floor(8×16/10)=12 ×4 → 57. HP 240 → 183
    const r = cashout(s);
    assert.deepEqual(enemyDamage(r.events).map((e) => e.amount), [9, 12, 12, 12, 12]);
    assert.equal(r.state.enemies[0].hp, 183);
    assert.equal(r.state.stats.allHeads5, 1);
    assert.equal(r.state.stats.allTails5, 0);
    assert.equal(r.state.stats.cashouts, 1);
    assert.equal(r.state.stats.maxCashoutTrip, 6);
    assert.equal(r.state.stats.maxTrip, 6);
  });

  test('§3.2 빈 테이블 정산 허용: 턴 종료 → 적 턴 → 턴 2', () => {
    const r = cashout(start()).state;
    assert.equal(r.turn, 2);
    assert.equal(r.player.hp, 63);
    assert.equal(r.enemies[0].hp, 24);
  });
});

// =============================================================================================
describe('콜 RULES §12 / §3.3-4', () => {
  test('§3.3-4 콜 적중: hit, 행운 +5, callsLeft −1, calls·callHits·callStreak', () => {
    let s = deal(['BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']);
    s = toss(s, 'k1', H, { call: 'H' }).state;
    assert.equal(s.table[0].called, 'H');
    assert.equal(s.table[0].hit, true);
    assert.equal(s.table[0].miss, false);
    assert.equal(s.player.luck, 5);
    assert.equal(s.player.callsLeft, 0);
    assert.deepEqual([s.stats.calls, s.stats.callHits, s.stats.callStreak, s.stats.maxCallStreak], [1, 1, 1, 1]);
  });

  test('§12-2 콜 빗나감: miss → instant 없음(페니 T 의 행운 +5 도 없음), 행운 −5', () => {
    let s = deal(['BAS_penny', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']);
    s = toss(s, 'k1', T, { call: 'H' }).state;
    assert.equal(s.table[0].miss, true);
    assert.equal(s.table[0].hit, false);
    assert.equal(s.player.luck, -5);
    assert.equal(s.stats.callHits, 0);
  });

  test('§3.3-4→7 콜 적중 행운 +5 와 instant 행운 +10 이 모두 적용(페니 H 콜 H → 15, 드로우 1)', () => {
    let s = deal(['BAS_penny', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']);
    s = toss(s, 'k1', H, { call: 'H' }).state;
    assert.equal(s.player.luck, 15);
    assert.equal(s.hand.length, 5);
  });

  test('§11-3 콜 T 에 가장자리 착지 → 적중', () => {
    let s = deal(['BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']);
    s = toss(s, 'k1', E, { call: 'T' }).state;
    assert.equal(s.table[0].hit, true);
    assert.equal(s.player.luck, 5);
  });

  test('§7.1 콜 적중 배수 → 트립 배수 순: 잽 T(3) 콜 T trip 1 → floor(3×3/2)=4 → floor(4×11/10)=4', () => {
    let s = deal(['BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']);
    s = toss(s, 'k1', T, { call: 'T' }).state;
    assert.equal(cashout(s).state.enemies[0].hp, 20);
  });

  test('§8.4 call 값 검사: "E" 등은 badCall, 콜 소진 후 noCalls', () => {
    const s = deal(['BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']);
    assertRejected(dispatch(C, s, { type: 'toss', inst: 'k1', call: 'E' }), s, 'badCall');
    const s1 = toss(s, 'k1', H, { call: 'H' }).state;
    assertRejected(dispatch(C, s1, { type: 'toss', inst: 'k2', call: 'T' }), s1, 'noCalls');
  });

  test('§3.1-1 콜 횟수 = CALLS_PER_TURN + modifiers.calls(2회), callStreak 는 빗나가면 0', () => {
    let s = deal(['BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab'], { extraModifiers: [{ calls: 1 }] });
    s = toss(s, 'k1', H, { call: 'H' }).state;
    s = toss(s, 'k2', H, { call: 'T' }).state;
    assert.equal(s.player.callsLeft, 0);
    assert.equal(s.stats.callStreak, 0);
    assert.equal(s.stats.maxCallStreak, 1);
    assert.equal(s.player.luck, 0); // +5 −5
  });
});

// =============================================================================================
describe('스트릭 RULES §9', () => {
  test('§9.1 H 뒤 T → streakAt 1, 보너스 없음', () => {
    let s = deal(['BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']);
    s = toss(s, 'k1', H).state;
    s = toss(s, 'k2', T).state;
    assert.equal(s.table[1].streakAt, 1);
    assert.equal(s.table[1].bonus, 0);
    assert.equal(s.stats.maxStreak, 1);
  });

  test('§9.1 E 는 와일드: H E T → E streakAt 2(bonus 2), T streakAt 3(bonus 2·드로우 1)', () => {
    let s = deal(['BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']);
    s = toss(s, 'k1', H).state;
    s = toss(s, 'k2', E).state;
    s = toss(s, 'k3', T).state;
    assert.deepEqual(s.table.map((c) => [c.streakAt, c.bonus]), [[1, 0], [2, 2], [3, 2]]);
    assert.deepEqual(insts(s.hand), ['k4', 'k5', 'k6']);
    assert.equal(s.stats.maxStreak, 3);
  });

  test('§9.2 modifiers.streakBonus 1 → 보너스 3', () => {
    let s = deal(['BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab'], { extraModifiers: [{ streakBonus: 1 }] });
    s = toss(s, 'k1', T).state;
    s = toss(s, 'k2', T).state;
    assert.equal(s.table[1].bonus, 3);
  });

  test('§7.5/§9.1 플립된 코인 streakAt 재계산·보너스 재지급, 뒤쪽 코인은 재평가 안 함', () => {
    // 잽 H, 잽 T, 거울 H(flip prev → 2번 T→H: streakAt 2 → bonus 2). 거울 자신은 착지 때 streakAt 1 유지.
    let s = deal(['BAS_jab', 'BAS_jab', 'UNC_mirror', 'BAS_jab', 'BAS_jab']);
    s = toss(s, 'k1', H).state;
    s = toss(s, 'k2', T).state;
    s = toss(s, 'k3', H).state;
    assert.deepEqual(s.table.map((c) => c.face), ['H', 'H', 'H']);
    assert.deepEqual(s.table.map((c) => [c.streakAt, c.bonus]), [[1, 0], [2, 2], [1, 0]]);
  });
});

// =============================================================================================
describe('적 턴·상태이상·방어 RULES §3.7 / §5 / §7.3', () => {
  test('§10.2 sequence 의도 순환: chip → guard → chip, guard 의 방어 5 는 다음 적 턴 시작까지', () => {
    const s1 = cashout(start()).state;
    assert.deepEqual(s1.enemies[0].intent, { move: 'guard' });
    const s2 = cashout(s1).state;
    assert.deepEqual(s2.enemies[0].intent, { move: 'chip' });
    assert.equal(s2.enemies[0].block, 5);
    const s3 = cashout(s2).state;
    assert.equal(s3.enemies[0].block, 0); // 적 턴 시작 방어 0 후 chip
  });

  test('§3.7-4 적 공격: 플레이어 방어 먼저 소모(방어 5, 칩 7 → hp 68, 방어 0)', () => {
    const s = cashout(mod(start(), (x) => { x.player.block = 5; })).state;
    assert.equal(s.player.hp, 68);
    assert.equal(s.player.block, 0);
  });

  test('§7.1 적 약화·힘·플레이어 취약: 칩 7 → 약화 5 / 힘 2 → 9 / 취약 → 10', () => {
    assert.equal(cashout(mod(start(), (x) => { x.enemies[0].statuses = { weak: 1 }; })).state.player.hp, 65);
    assert.equal(cashout(mod(start(), (x) => { x.enemies[0].statuses = { strength: 2 }; })).state.player.hp, 61);
    // 플레이어 취약은 플레이어 턴 종료에 먼저 −1 되므로 2 로 둔다
    assert.equal(cashout(mod(start(), (x) => { x.player.statuses = { vulnerable: 2 }; })).state.player.hp, 60);
  });

  test('§7.1 damageTakenFlat: 칩 7 − 2 = 5, 감산이 커도 최소 1', () => {
    assert.equal(cashout(start({ extraModifiers: [{ damageTakenFlat: 2 }] })).state.player.hp, 65);
    assert.equal(cashout(start({ extraModifiers: [{ damageTakenFlat: 10 }] })).state.player.hp, 69);
  });

  test('§3.7-5 적 턴 종료: weak·vulnerable·frail·marked −1, 힘 유지, 재생 +n 후 −1', () => {
    // 칩 floor((7+2)×3/4)=6 → hp 64. 재생 2: 20 → 22, 재생 1.
    const s = cashout(mod(start(), (x) => {
      x.enemies[0].hp = 20;
      x.enemies[0].statuses = { weak: 2, vulnerable: 1, marked: 1, frail: 1, strength: 2, regen: 2 };
    })).state;
    assert.equal(s.player.hp, 64);
    assert.deepEqual(s.enemies[0].statuses, { weak: 1, strength: 2, regen: 1 });
    assert.equal(s.enemies[0].hp, 22);
  });

  test('§3.7-2 적 용해: hp −melt 후 −1, 그 틱으로 죽으면 행동 없이 승리', () => {
    const a = cashout(mod(start(), (x) => { x.enemies[0].statuses = { melt: 4 }; })).state;
    assert.equal(a.enemies[0].hp, 20);
    assert.equal(a.enemies[0].statuses.melt, 3);
    const b = cashout(mod(start(), (x) => { x.enemies[0].hp = 3; x.enemies[0].statuses = { melt: 4 }; })).state;
    assert.equal(b.outcome, 'victory');
    assert.equal(b.player.hp, 70);
  });

  test('§3.7-4 기절: 행동 생략·stun −1, 다음 의도 선택은 진행(chip → guard)', () => {
    const s = cashout(mod(start(), (x) => { x.enemies[0].statuses = { stun: 1 }; })).state;
    assert.equal(s.player.hp, 70);
    assert.equal(s.enemies[0].statuses.stun, undefined);
    assert.deepEqual(s.enemies[0].intent, { move: 'guard' });
  });

  test('§5.9 코인 payout 으로 기절 부여 → 그 적 턴 행동 생략', () => {
    let s = deal(['COM_stunner', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']);
    s = toss(s, 'k1', H).state;
    const r = cashout(s).state;
    assert.equal(r.player.hp, 70);
  });

  test('§5.7 가시 2: 적 2×3 공격 → 적이 타마다 2 비공격 피해(6), 플레이어 −6', () => {
    const s = cashout(mod(start({ enemies: ['EN_test_striker'] }), (x) => { x.player.statuses = { spikes: 2 }; })).state;
    assert.equal(s.enemies[0].hp, 34);
    assert.equal(s.player.hp, 64);
  });

  test('§7.3 방어 획득: 민첩 2 → 8 / 허약 → floor(6×3/4)=4 (칩 7 으로 확인)', () => {
    let a = mod(deal(['BAS_shell', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']), (x) => { x.player.statuses = { dexterity: 2 }; });
    a = toss(a, 'k1', H).state;
    assert.equal(cashout(a).state.player.hp, 70);
    let f = mod(deal(['BAS_shell', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']), (x) => { x.player.statuses = { frail: 1 }; });
    f = toss(f, 'k1', H).state;
    assert.equal(cashout(f).state.player.hp, 67);
    let n = deal(['BAS_shell', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']);
    n = toss(n, 'k1', H).state;
    assert.equal(cashout(n).state.player.hp, 69);
  });

  test('§10.2 weighted(물방울 박쥐): 의도 ∈ {drip, jinx}, aiState.hist 끝 = 의도, 같은 시드 동일', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const s = start({ seed, enemies: ['EN_drip_bat'] });
      const mv = s.enemies[0].intent.move;
      assert.ok(['drip', 'jinx'].includes(mv));
      assert.equal(s.enemies[0].aiState.hist.at(-1), mv);
      assert.deepEqual(start({ seed, enemies: ['EN_drip_bat'] }), s);
    }
  });

  test('§3.7-4 적 행동 효과: drip 3×2 → hp 64 / jinx → 턴 2 징크스 1', () => {
    const d = cashout(mod(start({ enemies: ['EN_drip_bat'] }), (x) => { x.enemies[0].intent = { move: 'drip' }; })).state;
    assert.equal(d.player.hp, 64);
    const j = cashout(mod(start({ enemies: ['EN_drip_bat'] }), (x) => { x.enemies[0].intent = { move: 'jinx' }; })).state;
    assert.equal(j.player.statuses.jinx, 1);
    assert.equal(j.player.hp, 70);
  });

  test('§3.7-6 소환: 빈 slot 1 에 e1, 즉시 의도, spawnedTurn = 현재 턴, 이번 적 턴엔 행동 안 함', () => {
    const s = cashout(start({ enemies: ['EN_test_caller'] })).state;
    assert.equal(s.enemies.length, 2);
    const e1 = s.enemies[1];
    assert.deepEqual([e1.instId, e1.id, e1.slot, e1.hp, e1.alive, e1.spawnedTurn], ['e1', 'EN_slime_slot', 1, 24, true, 1]);
    assert.deepEqual(e1.intent, { move: 'chip' });
    assert.equal(s.player.hp, 70);
    noErr(s);
    const s2 = cashout(s).state; // 다음 적 턴에는 소환된 슬라임도 칩 7
    assert.equal(s2.player.hp, 63);
  });

  test('§3.7 죽은 적은 행동하지 않는다', () => {
    const s = cashout(mod(start({ enemies: ['EN_slime_slot', 'EN_slime_slot'] }), (x) => {
      x.enemies[0].hp = 0;
      x.enemies[0].alive = false;
      x.enemies[0].intent = null;
    })).state;
    assert.equal(s.player.hp, 63);
  });
});

// =============================================================================================
describe('의도 표시 RULES §10.1 / 계약 §8.13', () => {
  test('§8.13 chip: attack 7×1 합 7', () => {
    assert.deepEqual(intentView(C, start(), 'e0'), { icon: 'attack', secondary: null, damage: 7, times: 1, total: 7, hidden: false, vibe: false });
  });

  test('§8.13 예측식: 적 힘 2 → 9, 플레이어 취약 → floor(7×3/2)=10, 다단 3×2 합 6', () => {
    assert.equal(intentView(C, start({ enemyScale: { hpPct: 100, bossHpPct: 100, bossDmgPct: 100, strength: 2, houseHp: null, sealRelic: false } }), 'e0').damage, 9);
    assert.equal(intentView(C, mod(start(), (x) => { x.player.statuses = { vulnerable: 1 }; }), 'e0').damage, 10);
    const d = intentView(C, mod(start({ enemies: ['EN_drip_bat'] }), (x) => { x.enemies[0].intent = { move: 'drip' }; }), 'e0');
    assert.deepEqual([d.icon, d.damage, d.times, d.total], ['attack', 3, 2, 6]);
  });

  test('§10.1 방어 → defend, 징크스 부여 → vibe(vibe:true)', () => {
    assert.equal(intentView(C, mod(start(), (x) => { x.enemies[0].intent = { move: 'guard' }; }), 'e0').icon, 'defend');
    const v = intentView(C, mod(start({ enemies: ['EN_drip_bat'] }), (x) => { x.enemies[0].intent = { move: 'jinx' }; }), 'e0');
    assert.equal(v.icon, 'vibe');
    assert.equal(v.vibe, true);
  });

  test('§8.13 기절이면 stun 고정 모양', () => {
    const v = intentView(C, mod(start(), (x) => { x.enemies[0].statuses = { stun: 1 }; }), 'e0');
    assert.deepEqual(v, { icon: 'stun', secondary: null, damage: null, times: null, total: null, hidden: false, vibe: false });
  });

  test('§10.2 하우스: 첫 의도 rig(reactive 규칙 불성립 → phased p1 sequence), hidden deal → unknown', () => {
    const s = start({ kind: 'boss', enemies: ['BOSS_the_house'] });
    assert.deepEqual(s.enemies[0].intent, { move: 'rig' });
    assert.equal(s.enemies[0].maxHp, 320);
    assert.equal(intentView(C, s, 'e0').icon, 'vibe');
    const h = intentView(C, mod(s, (x) => { x.enemies[0].intent = { move: 'deal' }; }), 'e0');
    assert.equal(h.icon, 'unknown');
    assert.equal(h.hidden, true);
    assert.equal(h.damage, null);
    assert.equal(h.vibe, false);
  });
});

// =============================================================================================
describe('승리·패배 RULES §13.1~13.2 / 계약 §8.14', () => {
  const winState = () => {
    let s = mod(deal(['BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']), (x) => { x.enemies[0].hp = 5; });
    s = toss(s, 'k1', H).state;
    return cashout(s).state;
  };

  test('§13.1 승리: phase over·outcome victory·result, 적 alive false·intent null, killed 기록', () => {
    const s = winState();
    assert.equal(s.phase, 'over');
    assert.equal(s.outcome, 'victory');
    assert.equal(s.result.outcome, 'victory');
    assert.equal(s.enemies[0].alive, false);
    assert.equal(s.enemies[0].intent, null);
    assert.deepEqual(s.stats.killed.map((k) => (typeof k === 'string' ? k : k.id)), ['EN_slime_slot']);
    noErr(s);
  });

  test('§8.15-4 over 이후 모든 행동 battleOver, legalActions []', () => {
    const s = winState();
    for (const a of [{ type: 'toss', inst: 'k2' }, { type: 'cashout' }, { type: 'useItem', slot: 0 }, { type: 'choose', index: 0 }]) {
      assertRejected(dispatch(C, s, a), s, 'battleOver');
    }
    assert.deepEqual(legalActions(C, s), []);
  });

  test('§8.14 battleResult: 진행 중 null, 승리 후 계약 모양', () => {
    assert.equal(battleResult(start()), null);
    const r = battleResult(winState());
    assert.equal(r.outcome, 'victory');
    assert.equal(r.kind, 'normal');
    assert.equal(r.hp, 70);
    assert.equal(r.maxHp, 70);
    assert.equal(r.turns, 1);
    assert.equal(r.goldDelta, 0);
    assert.deepEqual(r.items, [null, null, null]);
    assert.deepEqual(r.pouchAdds, []);
    assert.deepEqual(r.killed, [{ id: 'EN_slime_slot', kind: 'normal' }]);
    assert.equal(r.stats.tosses, 1);
    for (const k of ['toss', 'bust', 'combat']) assert.ok(Number.isInteger(r.rng[k]));
    assert.equal(r.oneTurnBoss, false);
    assert.equal(r.fullHpBoss, false);
    assertJsonRoundTrip(r);
  });

  test('§13.1 패배: 적 공격으로 hp 0 → outcome defeat, result.hp 0', () => {
    const s = cashout(mod(start(), (x) => { x.player.hp = 5; })).state;
    assert.equal(s.phase, 'over');
    assert.equal(s.outcome, 'defeat');
    assert.equal(s.player.hp, 0);
    assert.equal(s.result.outcome, 'defeat');
    assert.equal(s.result.hp, 0);
    noErr(s);
  });

  test('§13.1 다수 적: 하나만 죽으면 전투 계속, 모두 죽어야 승리', () => {
    let s = mod(deal(['BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab'], { enemies: ['EN_slime_slot', 'EN_slime_slot'] }), (x) => { x.enemies[0].hp = 5; });
    s = toss(s, 'k1', H, { target: 'e0' }).state;
    s = cashout(s).state;
    assert.equal(s.outcome, null);
    assert.equal(s.enemies[0].alive, false);
    assert.equal(s.player.hp, 63); // e1 만 공격
  });

  test('§8.14 보스 1턴 처치·무피해: oneTurnBoss·fullHpBoss true (houseHp 10)', () => {
    // 잽 H trip 2 → floor(6×12/10)=7, 잽 H bonus 2 → floor(8×12/10)=9 → 16 ≥ 10
    let s = deal(['BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab'], {
      kind: 'boss', enemies: ['BOSS_the_house'], enemyScale: { hpPct: 100, bossHpPct: 100, bossDmgPct: 100, strength: 0, houseHp: 10, sealRelic: false },
    });
    assert.equal(s.enemies[0].maxHp, 10);
    s = toss(s, 'k1', H).state;
    s = toss(s, 'k2', H).state;
    const r = cashout(s).state.result;
    assert.equal(r.outcome, 'victory');
    assert.equal(r.kind, 'boss');
    assert.equal(r.oneTurnBoss, true);
    assert.equal(r.fullHpBoss, true);
    assert.deepEqual(r.killed, [{ id: 'BOSS_the_house', kind: 'boss' }]);
  });
});

// =============================================================================================
describe('legalActions / 미리보기 계약 §8.1 / §8.4', () => {
  test('§8.4 초기: 손 순서대로 (콜 없음 → H → T), 마지막 cashout(적 1명이면 target 없음)', () => {
    const s = start();
    const want = [];
    for (const c of s.hand) {
      want.push({ type: 'toss', inst: c.inst }, { type: 'toss', inst: c.inst, call: 'H' }, { type: 'toss', inst: c.inst, call: 'T' });
    }
    want.push({ type: 'cashout' });
    assert.equal(stableStringify(legalActions(C, s)), stableStringify(want));
  });

  test('§8.4 적 2명: 코인 × 생존 적 × 3 + cashout, 모든 toss 에 target', () => {
    const s = start({ enemies: ['EN_slime_slot', 'EN_slime_slot'] });
    const la = legalActions(C, s);
    assert.equal(la.length, 5 * 2 * 3 + 1);
    assert.deepEqual(la.at(-1), { type: 'cashout' });
    for (const a of la.slice(0, -1)) assert.ok(['e0', 'e1'].includes(a.target));
    assert.equal(la[0].inst, s.hand[0].inst);
  });

  test('§8.4 콜 소진 시 call 변형 없음 / 던질 수 없는 코인 제외', () => {
    const s = toss(deal(['BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']), 'k1', H, { call: 'H' }).state;
    assert.equal(legalActions(C, s).length, 4 + 1);
    const m = mod(deal(['BAS_jab', 'BAS_penny', 'BAS_jab', 'BAS_jab', 'BAS_jab'], {}, { hand: ['k1', 'k2'], discard: ['k3', 'k4', 'k5'] }), (x) => { x.player.mojo = 0; });
    assert.equal(stableStringify(legalActions(C, m)), stableStringify([
      { type: 'toss', inst: 'k2' }, { type: 'toss', inst: 'k2', call: 'H' }, { type: 'toss', inst: 'k2', call: 'T' }, { type: 'cashout' },
    ]));
  });

  test('§8.4 소모품 슬롯은 cashout 직전에 {type:useItem, slot}', () => {
    const la = legalActions(C, start({ items: [null, 'ITM_trip_candy', null] }));
    assert.deepEqual(la.at(-2), { type: 'useItem', slot: 1 });
    assert.deepEqual(la.at(-1), { type: 'cashout' });
  });

  test('§8.4 여러 시드 무작위 진행: legalActions 의 모든 행동은 거부되지 않고 불변 조건 유지', () => {
    for (const seed of [1, 2, 3, 7, 42]) {
      let s = createBattle(C, makeSetup({
        seed, speciesId: 'SP_glim', relics: ['REL_lucky_antenna'], player: { hp: 70, maxHp: 70 },
        pouch: makePouch(['BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_shell', 'BAS_shell', 'BAS_penny', 'GLM_star_chart', 'UNC_mirror', 'COM_streak_hammer', 'RAR_third_eye']),
        enemies: ['EN_slime_slot', 'EN_drip_bat'], items: ['ITM_trip_candy', 'ITM_mirror_candy', null],
      })).state;
      const pouchInsts = Array.from({ length: 10 }, (_, i) => `k${i + 1}`);
      for (let step = 0; step < 150 && s.phase !== 'over'; step++) {
        const la = legalActions(C, s);
        assert.ok(la.length > 0);
        const a = la[(step * 31 + seed) % la.length];
        const r = dispatch(C, s, a);
        assert.notEqual(r.events[0]?.t, 'rejected', `seed ${seed} step ${step}: ${JSON.stringify(a)} 거부`);
        s = r.state;
        assert.deepEqual(checkBattleInvariants(s, { pouchInsts }), [], `seed ${seed} step ${step}`);
      }
      assertJsonRoundTrip(s);
    }
  });

  test('§8.1 canToss: 모조/푸시/불가 모드와 cost', () => {
    const s = deal(['BAS_jab', 'COM_mushroom_drum', 'COM_free_flick', 'BAS_jab', 'BAS_jab']);
    const a = canToss(C, s, 'k1');
    assert.deepEqual([a.ok, a.mode, a.cost], [true, 'mojo', 1]);
    const m0 = mod(s, (x) => { x.player.mojo = 0; });
    const b = canToss(C, m0, 'k2');
    assert.deepEqual([b.ok, b.mode, b.reason], [false, null, 'noPush']);
    const noFree = mod(arrange(s, { hand: ['k2'], discard: ['k1', 'k3', 'k4', 'k5'] }), (x) => { x.player.mojo = 1; });
    const c = canToss(C, noFree, 'k2');
    assert.deepEqual([c.ok, c.mode, c.cost], [true, 'push', 2]);
    assert.equal(canToss(C, s, 'k99').ok, false);
  });

  test('§8.1 tossOdds: 잽 기본 pH 50·pE 2·만분율 odds·bustPct·tripGain, 상태 불변', () => {
    const s = start();
    const inst = s.hand[0].inst;
    const o = assertNotMutated(s, (x) => tossOdds(C, x, inst));
    // [FX9] 드라이런 필드(bustMin·bustByFace·bustExact…)가 추가됐다 — 계약 필드만 비교
    const { pH, pE, odds, bustPct, tripGain } = o;
    assert.deepEqual({ pH, pE, odds, bustPct, tripGain }, { pH: 50, pE: 2, odds: { H: 4900, T: 4900, E: 200 }, bustPct: 0, tripGain: 1 });
    assert.deepEqual(o.bustByFace, { H: 0, T: 0, E: 0 });
    assert.equal(o.bustExact, true);
    const t4 = tossOdds(C, mod(s, (x) => { x.player.trip = 4; }), inst);
    assert.equal(t4.bustPct, 20); // 토스 후 trip 5
    const push = tossOdds(C, mod(s, (x) => { x.player.trip = 3; x.player.mojo = 0; }), inst);
    assert.equal(push.tripGain, 2);
    assert.equal(push.bustPct, 20);
  });

  test('§6.3/E55 foresightPreview: foresight 0 → null, >0 → 다음 굴림(r1,r2) 미리보기, 스트림 불변', () => {
    const s = start();
    const inst = s.hand[0].inst;
    assert.equal(foresightPreview(C, s, inst), null);
    const f = mod(s, (x) => { x.player.foresight = 1; x.rng.toss = rs([37, 20]); });
    const p1 = assertNotMutated(f, (x) => foresightPreview(C, x, inst));
    assert.deepEqual(p1, [{ face: 'H', r1: 37, r2: 20 }]);
    assert.deepEqual(foresightPreview(C, f, inst), p1);
  });

  test('§8.1 cashoutPreview: 현재 trip·콜·보너스로 "지금 정산하면", 상태 불변', () => {
    let s = deal(['BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']);
    s = toss(s, 'k1', H, { call: 'H' }).state; // floor(6×3/2)=9 → trip 2 → floor(9×12/10)=10
    s = toss(s, 'k2', T).state; // floor(3×12/10)=3
    const p = assertNotMutated(s, (x) => cashoutPreview(C, x));
    assert.deepEqual(p.map((x) => [x.inst, x.damage]), [['k1', 10], ['k2', 3]]);
  });

  test('§8.1 createBattleSession: getState·dispatch(→events)·legalActions 위임', () => {
    const sess = createBattleSession(C, makeSetup());
    assert.deepEqual(sess.getState(), createBattle(C, makeSetup()).state);
    assert.deepEqual(sess.legalActions(), legalActions(C, sess.getState()));
    const ev = sess.dispatch({ type: 'cashout' });
    assert.ok(Array.isArray(ev));
    assert.equal(sess.getState().turn, 2);
  });
});

// =============================================================================================
describe('불변성·직렬화·결정론 계약 §0.4 / §0.5 / §8.15', () => {
  test('§0.5 dispatch 는 입력을 바꾸지 않는다(toss·cashout·거부)', () => {
    const s = deal(['BAS_penny', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab', 'BAS_jab']);
    assertNotMutated(s, (x) => dispatch(C, x, { type: 'toss', inst: 'k1' }));
    assertNotMutated(s, (x) => dispatch(C, x, { type: 'cashout' }));
    assertNotMutated(s, (x) => dispatch(C, x, { type: 'toss', inst: 'nope' }));
  });

  test('§0.5 상태·이벤트는 행동마다 JSON 직렬화 가능', () => {
    let s = deal(['BAS_penny', 'UNC_mirror', 'RAR_third_eye', 'BAS_jab', 'BAS_shell', 'BAS_jab']);
    for (const a of [{ type: 'toss', inst: 'k1' }, { type: 'toss', inst: 'k2' }, { type: 'toss', inst: 'k3' }, { type: 'cashout' }]) {
      const r = run(s, a);
      assertJsonRoundTrip(r.state);
      assertJsonRoundTrip(r.events);
      s = r.state;
    }
  });

  test('§0.4 같은 상태 + 같은 행동열 → 같은 상태·이벤트', () => {
    const play = () => {
      let s = start({ seed: 777, enemies: ['EN_drip_bat', 'EN_slime_slot'] });
      const all = [];
      for (let i = 0; i < 4; i++) {
        const la = legalActions(C, s);
        const r = dispatch(C, s, la[0]);
        all.push(r.events);
        s = r.state;
        const c = dispatch(C, s, { type: 'cashout' });
        all.push(c.events);
        s = c.state;
        if (s.phase === 'over') break;
      }
      return { s, all };
    };
    assertDeterministic(play);
  });

  test('§14/E60 JSON 왕복한 상태에서 같은 행동열 → 같은 상태 해시', () => {
    let a = start({ seed: 31337 });
    a = run(a, { type: 'toss', inst: a.hand[0].inst }).state;
    const b = JSON.parse(JSON.stringify(a));
    const seq = (s) => {
      let x = run(s, { type: 'toss', inst: s.hand[0].inst }).state;
      x = cashout(x).state;
      return hashState(x);
    };
    assert.equal(seq(b), seq(a));
  });
});

// =============================================================================================
// GDD §4.3 예시 턴 A·B·C 재현 (RULES 수식 그대로; GDD 본문과 다른 지점은 주석에 RULES 근거)
// =============================================================================================
describe('GDD §4.3 예시 A — 글림 "안전한 콜"', () => {
  // 주머니: k1 잽, k2 잽, k3 껍질, k4 별자리표, k5 운세 다트, k6 거울. 손 k1~k5, 드로우 [k6].
  // 글림 = speciesId SP_glim(행운 base 10·콜 2), 시작 유물 없음(GDD 의 pH 70 은 축복 없는 값).
  const setupA = () => deal(['BAS_jab', 'BAS_jab', 'BAS_shell', 'GLM_star_chart', 'COM_fortune_dart', 'UNC_mirror'], { speciesId: 'SP_glim' });
  const stepsTo4 = () => {
    let s = setupA();
    const r1 = toss(s, 'k4', [50, 69]); // 1. 별자리표 pH 70 → r2 69 H
    s = r1.state;
    const r2 = toss(s, 'k5', [50, 84], { call: 'H' }); // 2. 다트 콜 H, pH 60+25=85 → H
    s = r2.state;
    const r3 = toss(s, 'k1', [50, 79]); // 3. 잽 pH 80 → H
    s = r3.state;
    const r4 = toss(s, 'k3', [50, 80]); // 4. 껍질 pH 80 → r2 80 T
    return { s: r4.state, evs: [r1.events, r2.events, r3.events, r4.events] };
  };

  test('A1~A4: 행운 10→25→30, 드로우 거울, 콜 적중, 스트릭 2·3, trip 4, 판정 없음', () => {
    const s0 = setupA();
    assert.equal(s0.player.luck, 10);
    assert.equal(s0.player.callsLeft, 2);
    const bust0 = s0.rng.bust;
    const { s, evs } = stepsTo4();
    assert.deepEqual(evs.map((e) => firstEvent(e, 'toss').pH), [70, 85, 80, 80]);
    assert.equal(s.player.luck, 30);
    assert.equal(s.player.mojo, 0);
    assert.equal(s.player.trip, 4);
    assert.equal(s.player.callsLeft, 1);
    assert.equal(s.rng.bust, bust0);
    assert.deepEqual(insts(s.hand), ['k2', 'k6']);
    assert.deepEqual(s.table.map((c) => [c.inst, c.face, c.streakAt, c.bonus]), [['k4', 'H', 1, 0], ['k5', 'H', 2, 2], ['k1', 'H', 3, 2], ['k3', 'T', 1, 0]]);
    assert.equal(s.table[1].hit, true);
  });

  test('A5: 0비용 거울이 있어 잽 푸시 불가(noPush) → 거울 토스: trip 5 판정 r 63 안전, 껍질 T→H streakAt 4(bonus 2·모조 +1)', () => {
    const { s } = stepsTo4();
    assertRejected(dispatch(C, s, { type: 'toss', inst: 'k2' }), s, 'noPush');
    assert.equal(canToss(C, s, 'k2').reason, 'noPush');
    const r = toss(s, 'k6', [50, 79], { bust: [63] });
    const a = r.state;
    assert.equal(a.table.length, 5);
    assert.equal(a.player.trip, 5);
    assert.equal(a.rng.bust, adv(rs([63]), 1));
    assert.deepEqual(a.table.map((c) => c.face), ['H', 'H', 'H', 'H', 'H']);
    assert.deepEqual(a.table.map((c) => [c.streakAt, c.bonus]), [[1, 0], [2, 2], [3, 2], [4, 2], [1, 0]]);
    assert.equal(a.player.mojo, 1);
    assert.deepEqual(canToss(C, a, 'k2').mode, 'mojo'); // 이제 잽을 모조로 던질 수 있다
  });

  test('A6: 정산 배수 15 — 다트 9→13→19, 잽 8→12 로 적 사망(승리 시 남은 payout 중단: 껍질 방어 미지급)', () => {
    const { s } = stepsTo4();
    const a = toss(s, 'k6', [50, 79], { bust: [63] }).state;
    const r = cashout(a);
    assert.deepEqual(enemyDamage(r.events).map((e) => [e.inst, e.amount]), [['k5', 19], ['k1', 12]]);
    assert.deepEqual(eventsOf(r.events, 'payout').map((e) => e.inst), ['k4', 'k5', 'k1']);
    assert.equal(r.state.outcome, 'victory');
    assert.equal(r.state.player.block, 0); // GDD "방어 8" 은 RULES §3.5-4 에 따라 지급되지 않음
    assert.equal(r.state.turn, 1);
  });
});

describe('GDD §4.3 예시 B — 무그 "한 번 더?"', () => {
  // 무그 = 수정자 tripSafe +1·bustDamagePct 0·dazedOnBust 1. 적 거울 선인장 HP 60 의도 공격 12. 체력 40.
  // 주머니: k1 포자 폭탄, k2 잽, k3 잽+(H 강화), k4 껍질, k5 버섯 북.
  const setupB = () => deal(
    ['COM_spore_bomb', 'BAS_jab', 'BAS_jab', 'BAS_shell', 'COM_mushroom_drum'],
    { kind: 'elite', enemies: ['EL_test_cactus'], player: { hp: 40, maxHp: 75 }, extraModifiers: [{ tripSafe: 1, bustDamagePct: 0, dazedOnBust: 1 }] },
    {}, { up: { 2: { H: 1 } } },
  );
  const steps1to3 = () => {
    let s = setupB();
    s = toss(s, 'k1', [50, 31]).state; // 1. 포자 폭탄 pH 40, r2 31 → H, trip 1+1(instant) = 2
    s = toss(s, 'k3', H).state; // 2. 잽+ H, 스트릭 2 → bonus 2, trip 3
    s = toss(s, 'k2', T).state; // 3. 잽 T, trip 4
    return s;
  };

  test('B1~B3: tripSafe 5, 모조 0, trip 4, 판정 없음, 잽+ bonus 2', () => {
    const s0 = setupB();
    assert.equal(s0.player.tripSafe, 5);
    assert.equal(intentView(C, s0, 'e0').damage, 12);
    const bust0 = s0.rng.bust;
    const s = steps1to3();
    assert.equal(s.player.mojo, 0);
    assert.equal(s.player.trip, 4);
    assert.equal(s.rng.bust, bust0);
    assert.deepEqual(s.table.map((c) => [c.face, c.bonus]), [['H', 0], ['H', 2], ['T', 0]]);
  });

  test('B3: 손 껍질(1)·북(2) 모조 0 → 둘 다 푸시 가능, "지금 정산하면" 코인별 floor 15·15·4', () => {
    const s = steps1to3();
    assert.equal(canToss(C, s, 'k4').mode, 'push');
    assert.equal(canToss(C, s, 'k5').mode, 'push');
    // 11×14/10=15, (9+2)×14/10=15, 3×14/10=4 (GDD 의 35 는 합산 후 배수 — RULES §7.1 은 타마다 floor)
    assert.deepEqual(cashoutPreview(C, s).map((x) => x.damage), [15, 15, 4]);
  });

  test('B4: 푸시 북 → trip 6, pBust 20(safe 5), r 8 → 배드 트립: 4장 상실·자해 0·혼미 1·trip 0', () => {
    const s = steps1to3();
    const r = toss(s, 'k5', H, { bust: [8] });
    const b = r.state;
    assert.equal(firstEvent(r.events, 'toss').mode, 'push');
    assert.deepEqual(b.table, []);
    assert.equal(b.discardPile.length, 4);
    assert.equal(b.player.hp, 40);
    assert.equal(b.player.statuses.dazed, 1);
    assert.equal(b.player.trip, 0);
    assert.equal(b.stats.busts, 1);
  });

  test('B5~B6: 껍질 푸시(trip 2) → 정산 방어 6, 적 공격 12 → 체력 34, 다음 턴 드로우 4', () => {
    let s = toss(steps1to3(), 'k5', H, { bust: [8] }).state;
    const bust0 = s.rng.bust;
    s = toss(s, 'k4', H, { type: 'push' }).state;
    assert.equal(s.player.trip, 2);
    assert.equal(s.rng.bust, bust0);
    const r = cashout(s).state;
    assert.equal(r.enemies[0].hp, 60);
    assert.equal(r.player.hp, 34);
    assert.equal(r.turn, 2);
    assert.equal(r.hand.length, 4);
    assert.equal(r.player.statuses.dazed, undefined);
    noErr(r, { pouchInsts: ['k1', 'k2', 'k3', 'k4', 'k5'] });
  });
});

describe('GDD §4.3 예시 C — 눌 "뒷면 빌드와 패턴"', () => {
  // 눌 = luckBase −20·tailsBonus 2 + "뒷면 착지 시 트립 −1(턴당 2회)" 트리거(테스트 유물 REL_test_null 로 같은 정의).
  // 징크스 1. 적 주교(HP 90, 의도 글리치 2). 주머니 k1 칼날, k2 칼날, k3 역행, k4 공허 북, k5 껍질, k6 거울(드로우).
  const setupC = () => deal(
    ['COM_shade_blade', 'COM_shade_blade', 'COM_inverse_coin', 'UNC_void_drum', 'BAS_shell', 'UNC_mirror'],
    { enemies: ['EN_test_bishop'], relics: ['REL_test_null'], playerStatus: { jinx: 1 }, extraModifiers: [{ luckBase: -20, tailsBonus: 2 }] },
  );
  const steps = () => {
    const out = [];
    let s = setupC();
    out.push(toss(s, 'k3', [50, 44])); // 1. 역행 pH 25, r2 44 → T: 행운 −30, 드로우 거울, trip 1−1 = 0
    s = out.at(-1).state;
    out.push(toss(s, 'k1', [50, 50])); // 2. 칼날 pH 15 → T, 스트릭 2(bonus 2), trip 0
    s = out.at(-1).state;
    out.push(toss(s, 'k2', [50, 50])); // 3. 칼날 T, 스트릭 3(bonus 2), trip 1(패시브 소진)
    s = out.at(-1).state;
    out.push(toss(s, 'k6', [50, 10])); // 4. 거울 pH 15 → r2 10 H: 칼날2 T→H(streakAt 1), trip 2
    s = out.at(-1).state;
    out.push(toss(s, 'k4', [50, 50])); // 5. 푸시 공허 북 → T, trip 4(safe 4: 판정 없음)
    return out;
  };

  test('C1~C3: pH 25→15, 행운 −30, 패시브 턴당 2회 후 trip 1', () => {
    const out = steps();
    assert.deepEqual(out.slice(0, 3).map((r) => firstEvent(r.events, 'toss').pH), [25, 15, 15]);
    assert.deepEqual(out.slice(0, 3).map((r) => r.state.player.trip), [0, 0, 1]);
    const s3 = out[2].state;
    assert.equal(s3.player.luck, -30);
    assert.equal(s3.player.mojo, 0);
    assert.deepEqual(s3.table.map((c) => [c.face, c.streakAt, c.bonus]), [['T', 1, 0], ['T', 2, 2], ['T', 3, 2]]);
    assert.deepEqual(insts(s3.hand), ['k4', 'k5', 'k6']);
  });

  test('C4~C5: 거울 H 가 칼날2 를 H 로(보너스 2 유지·streakAt 1), 푸시 북 T, 패턴 TTHHT, trip 4 판정 없음', () => {
    const out = steps();
    const s4 = out[3].state;
    assert.deepEqual(s4.table.map((c) => c.face), ['T', 'T', 'H', 'H']);
    assert.deepEqual([s4.table[2].streakAt, s4.table[2].bonus], [1, 2]);
    assert.equal(s4.player.trip, 2);
    const r5 = out[4];
    assert.equal(firstEvent(r5.events, 'toss').mode, 'push');
    assert.equal(r5.state.player.trip, 4);
    assert.equal(r5.state.rng.bust, s4.rng.bust);
    assert.deepEqual(r5.state.table.map((c) => c.face), ['T', 'T', 'H', 'H', 'T']);
  });

  test('C6: 정산 배수 14 — 칼날1 (8+2+2)→16, 칼날2 (2+2)→5, 북 else (4+2)→8, 총 29 → 주교 61, 이후 글리치 2', () => {
    const s5 = steps()[4].state;
    const r = cashout(s5);
    assert.deepEqual(enemyDamage(r.events).map((e) => [e.inst, e.amount]), [['k1', 16], ['k2', 5], ['k4', 8]]);
    assert.equal(r.state.enemies[0].hp, 61);
    assert.equal(r.state.turn, 2);
    assert.equal(r.state.player.statuses.glitch, 2);
    assert.equal(r.state.player.statuses.jinx, undefined); // 징크스는 플레이어 턴 종료에 소멸
    assert.equal(r.state.player.luck, -20);
  });
});
