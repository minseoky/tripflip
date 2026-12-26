// content.js — 계약 §4(로드·검증·조회·CoinView·수정자·보상 풀), DATA_SCHEMA §12, 계약 §20 #11·#16·#51·#60.
// 픽스처(test/helpers/fixtures.js)만 쓴다. 실제 data/*.json 은 test/data/real_content.test.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateContent, createContent } from '../../src/shared/content.js';
import { DEFAULT_CONSTANTS, MODIFIER_DEFAULTS, MODIFIER_KEYS } from '../../src/shared/constants.js';
import { fixtureRaw, FIXTURE_IDS, assertNotMutated, assertJsonRoundTrip } from '../helpers/index.js';

const make = (mutate) => {
  const raw = fixtureRaw();
  if (mutate) mutate(raw);
  return createContent(raw);
};
const check = (mutate) => {
  const raw = fixtureRaw();
  mutate(raw);
  return validateContent(raw);
};
const has = (list, code, file, id) => list.some((e) => e.code === code && (file === undefined || e.file === file) && (id === undefined || e.id === id));
function assertErr(res, code, file, id) {
  assert.equal(res.ok, false, `${code}: ok 이어서는 안 된다`);
  assert.ok(has(res.errors, code, file, id), `${code}/${file}/${id} 없음: ${JSON.stringify(res.errors.map((e) => [e.code, e.file, e.id]))}`);
}
const coinOf = (raw, id) => raw.coins.coins.find((c) => c.id === id);
const relicOf = (raw, id) => raw.relics.relics.find((r) => r.id === id);
const enemyOf = (raw, id) => raw.enemies.enemies.find((e) => e.id === id);
const house = (raw) => raw.bosses.bosses[0];
const glim = (raw) => raw.species.species[0];
const event0 = (raw) => raw.events.events[0];

// =========================================================================================
// validateContent / createContent 기본
// =========================================================================================

test('계약 §4.2 validateContent(픽스처): ok, errors 없음', () => {
  const r = validateContent(fixtureRaw());
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  assert.deepEqual(r.errors, []);
  assert.ok(Array.isArray(r.warnings));
});

test('계약 §4.2 validateContent: 절대 throw 하지 않는다(null·숫자·문자열·배열 → ok:false)', () => {
  for (const bad of [null, undefined, 42, 'raw', [], {}]) {
    let r;
    assert.doesNotThrow(() => { r = validateContent(bad); });
    assert.equal(r.ok, false);
    assert.ok(r.errors.length > 0);
  }
});

test('계약 §4.2 validateContent: ok === (errors.length === 0)', () => {
  for (const raw of [fixtureRaw(), (() => { const r = fixtureRaw(); delete r.items; return r; })()]) {
    const res = validateContent(raw);
    assert.equal(res.ok, res.errors.length === 0);
  }
});

test('계약 §4.2 ValidationError 모양 { code, file, id, path, msg }', () => {
  const r = check((raw) => { coinOf(raw, 'BAS_jab').heads = 99; });
  for (const e of r.errors) {
    for (const k of ['code', 'file', 'id', 'path', 'msg']) assert.ok(k in e, `키 ${k}`);
    assert.equal(typeof e.code, 'string');
  }
});

test('계약 §4.2 validateContent: 입력 불변', () => {
  assertNotMutated(fixtureRaw(), validateContent);
});

test('계약 §4.2 createContent: 검증 실패 → throw INVALID_CONTENT (err.errors 배열)', () => {
  const raw = fixtureRaw();
  coinOf(raw, 'BAS_jab').heads = 99;
  try {
    createContent(raw);
    assert.fail('throw 해야 한다');
  } catch (e) {
    assert.equal(e.code, 'INVALID_CONTENT');
    assert.ok(Array.isArray(e.errors) && has(e.errors, 'BAD_RANGE', 'coins', 'BAS_jab'));
  }
});

test('계약 §4.2 createContent({validate:false}): 검증 생략 — 범위 밖 값도 throw 안 함', () => {
  const raw = fixtureRaw();
  coinOf(raw, 'BAS_jab').heads = 99;
  assert.doesNotThrow(() => createContent(raw, { validate: false }));
});

test('계약 §4.2 createContent: 입력 불변', () => {
  assertNotMutated(fixtureRaw(), (raw) => createContent(raw));
});

test('계약 §4.2 createContent: 반환 객체·하위 객체 깊게 동결', () => {
  const c = make();
  assert.ok(Object.isFrozen(c));
  const coin = c.getCoin('BAS_jab');
  assert.ok(Object.isFrozen(coin));
  assert.ok(Object.isFrozen(coin.faces.H.payout));
  assert.ok(Object.isFrozen(coin.faces.H.payout[0]));
  assert.ok(Object.isFrozen(c.constants.GOLD));
  assert.throws(() => { coin.name = 'x'; }, TypeError);
});

test('계약 §4.1 선택 키 생략(achievements·assets_manifest·constants) → 유효, 기본값', () => {
  const raw = fixtureRaw();
  delete raw.achievements;
  delete raw.assets_manifest;
  delete raw.constants;
  assert.equal(validateContent(raw).ok, true);
  const c = createContent(raw);
  assert.deepEqual(c.listAchievements(), []);
  assert.equal(c.getAsset('coin_bas_jab_h'), undefined);
  assert.equal(c.constants.BASE_MOJO, DEFAULT_CONSTANTS.BASE_MOJO);
  assert.equal(c.constants.MERGED_HEADS, 5);
});

test('계약 §4.1·§20 #60 constants: DEFAULT_CONSTANTS 위에 얕은 병합(data 가 이김)', () => {
  const c = make((raw) => { raw.constants = { BASE_MOJO: 4 }; });
  assert.equal(c.constants.BASE_MOJO, 4);
  assert.equal(c.constants.HAND_MAX, 10);
  assert.equal(c.constants.RELIC_FALLBACK_GOLD, 50);
  assert.deepEqual(c.constants.GOLD, DEFAULT_CONSTANTS.GOLD);
});

test('계약 §4.1 constants: 객체 값(GOLD)은 통째 교체(깊은 병합 아님)', () => {
  const c = make((raw) => { raw.constants.GOLD = { normal: [1, 2] }; });
  assert.deepEqual(c.constants.GOLD, { normal: [1, 2] });
});

test('계약 §4.1 그 밖의 키(flavor·lore)는 무시하고 content.extra 로 노출', () => {
  const r = check((raw) => { raw.flavor = { lines: ['a'] }; raw.lore = { x: 1 }; });
  assert.equal(r.ok, true);
  const c = make((raw) => { raw.flavor = { lines: ['a'] }; raw.lore = { x: 1 }; });
  assert.deepEqual(c.extra.flavor, { lines: ['a'] });
  assert.deepEqual(c.extra.lore, { x: 1 });
});

// =========================================================================================
// 조회 API (계약 §4.4)
// =========================================================================================

test('계약 §4.4 getCoin/hasCoin: 원본 값, 모르는 ID → UNKNOWN_ID', () => {
  const c = make();
  assert.equal(c.getCoin('BAS_jab').name, '네온 잽');
  assert.equal(c.hasCoin('BAS_jab'), true);
  assert.equal(c.hasCoin('BAS_nope'), false);
  assert.throws(() => c.getCoin('BAS_nope'), { code: 'UNKNOWN_ID' });
});

test('계약 §4.4 listCoins: coins.json 순서, rarity·species·tag 필터, species:null = 공용만', () => {
  const c = make();
  const ids = (l) => l.map((x) => x.id);
  assert.deepEqual(ids(c.listCoins()), [...FIXTURE_IDS.coins]);
  assert.deepEqual(ids(c.listCoins({ rarity: 'basic' })), ['BAS_jab', 'BAS_shell', 'BAS_penny']);
  assert.deepEqual(ids(c.listCoins({ rarity: 'rare' })), ['RAR_third_eye', 'RAR_golden_edge']);
  assert.deepEqual(ids(c.listCoins({ species: 'SP_glim' })), ['GLM_star_chart']);
  assert.deepEqual(ids(c.listCoins({ species: null, rarity: 'common' })), ['COM_streak_hammer']);
  assert.deepEqual(ids(c.listCoins({ tag: 'luck' })), ['BAS_penny', 'GLM_star_chart']);
  assert.deepEqual(ids(c.listCoins({ tag: 'strike', rarity: 'rare' })), ['RAR_golden_edge']);
});

test('계약 §4.4 getSpecies/listSpecies', () => {
  const c = make();
  assert.equal(c.getSpecies('SP_glim').maxHp, 70);
  assert.deepEqual(c.listSpecies().map((s) => s.id), ['SP_glim']);
  assert.throws(() => c.getSpecies('SP_moog'), { code: 'UNKNOWN_ID' });
});

test('계약 §4.4 getRelic/listRelics({kind})', () => {
  const c = make();
  assert.equal(c.getRelic('REL_insurance').kind, 'common');
  assert.deepEqual(c.listRelics().map((r) => r.id), [...FIXTURE_IDS.relics]);
  assert.deepEqual(c.listRelics({ kind: 'common' }).map((r) => r.id), [...FIXTURE_IDS.commonRelics]);
  assert.deepEqual(c.listRelics({ kind: 'starter' }).map((r) => r.id), ['REL_lucky_antenna']);
  assert.throws(() => c.getRelic('REL_nope'), { code: 'UNKNOWN_ID' });
});

test('계약 §4.4 getItem/listItems', () => {
  const c = make();
  assert.equal(c.getItem('ITM_trip_candy').price, 40);
  assert.deepEqual(c.listItems().map((i) => i.id), [...FIXTURE_IDS.items]);
  assert.throws(() => c.getItem('ITM_nope'), { code: 'UNKNOWN_ID' });
});

test('계약 §4.4 getEnemy/hasEnemy/listEnemies: enemies ∪ bosses, kind·act 필터', () => {
  const c = make();
  assert.equal(c.getEnemy('BOSS_the_house').hp, 320);
  assert.equal(c.hasEnemy('EN_slime_slot'), true);
  assert.equal(c.hasEnemy('EN_nope'), false);
  assert.throws(() => c.getEnemy('EN_nope'), { code: 'UNKNOWN_ID' });
  assert.deepEqual(c.listEnemies().map((e) => e.id), ['EN_slime_slot', 'EN_drip_bat', 'EL_moon_rabbit', 'BOSS_the_house']);
  assert.deepEqual(c.listEnemies({ kind: 'normal' }).map((e) => e.id), ['EN_slime_slot', 'EN_drip_bat']);
  assert.deepEqual(c.listEnemies({ kind: 'boss' }).map((e) => e.id), ['BOSS_the_house']);
  assert.deepEqual(c.listEnemies({ act: 1 }).map((e) => e.id), ['EN_slime_slot', 'EN_drip_bat', 'EL_moon_rabbit']);
});

test('계약 §4.4 getEncounters(act): 모양 {weak,strong,elite,boss}, 없는 막 → UNKNOWN_ID', () => {
  const c = make();
  const e1 = c.getEncounters(1);
  assert.deepEqual(e1.weak, [['EN_slime_slot'], ['EN_drip_bat']]);
  assert.deepEqual(e1.boss, ['BOSS_the_house']);
  assert.deepEqual(c.getEncounters(4), { weak: [], strong: [], elite: [['EL_moon_rabbit']], boss: ['BOSS_the_house'] });
  assert.throws(() => c.getEncounters(5), { code: 'UNKNOWN_ID' });
  assert.throws(() => c.getEncounters(0), { code: 'UNKNOWN_ID' });
});

test('계약 §4.4 getEvent/listEvents({act}): acts 없으면 1~3 만', () => {
  const c = make();
  assert.equal(c.getEvent('EV_street_flipper').choices.length, 2);
  assert.deepEqual(c.listEvents().map((e) => e.id), ['EV_street_flipper']);
  for (const act of [1, 2, 3]) assert.deepEqual(c.listEvents({ act }).map((e) => e.id), ['EV_street_flipper'], `act ${act}`);
  assert.deepEqual(c.listEvents({ act: 4 }), []);
  assert.throws(() => c.getEvent('EV_nope'), { code: 'UNKNOWN_ID' });
});

test('계약 §4.4 listEvents({act}): acts 가 있으면 포함하는 막만', () => {
  const c = make((raw) => { event0(raw).acts = [2, 4]; });
  assert.deepEqual(c.listEvents({ act: 1 }), []);
  assert.deepEqual(c.listEvents({ act: 2 }).map((e) => e.id), ['EV_street_flipper']);
  assert.deepEqual(c.listEvents({ act: 4 }).map((e) => e.id), ['EV_street_flipper']);
});

test('계약 §4.4 getAct/listActs/getDose/listDoses: 도즈 0 은 null', () => {
  const c = make();
  assert.equal(c.getAct(1).id, 'ACT_1');
  assert.equal(c.getAct(4).rows, 3);
  assert.throws(() => c.getAct(5), { code: 'UNKNOWN_ID' });
  assert.deepEqual(c.listActs().map((a) => a.n), [1, 2, 3, 4]);
  assert.equal(c.getDose(0), null);
  assert.equal(c.getDose(10).houseHp, 400);
  assert.deepEqual(c.listDoses().map((d) => d.n), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
});

test('계약 §4.4 getAchievement/listAchievements', () => {
  const c = make();
  assert.equal(c.getAchievement('ACH_edge_10').reward.id, 'RAR_golden_edge');
  assert.deepEqual(c.listAchievements().map((a) => a.id), [...FIXTURE_IDS.achievements]);
  assert.throws(() => c.getAchievement('ACH_nope'), { code: 'UNKNOWN_ID' });
});

test('계약 §4.4 getAsset: 있으면 Asset, 없으면 undefined(throw 아님), palette 32색', () => {
  const c = make();
  assert.equal(c.getAsset('coin_body').frames, 13);
  assert.equal(c.getAsset('alien_slime_slot').w, 64);
  assert.equal(c.getAsset('no_such_asset'), undefined);
  assert.equal(c.palette.length, 32);
  assert.equal(c.palette[0], '#05030f');
});

// =========================================================================================
// CoinView (계약 §4.4.1)
// =========================================================================================

const EXAMPLE_VIEW = {
  id: 'BAS_jab', name: '네온 잽', rarity: 'basic', species: null, cost: 1, heads: 50, edge: 2, trip: 1,
  tags: ['strike'], retain: false, vanish: false, merged: false, swapped: false, art: 'coin_bas_jab',
  faces: {
    H: { instant: [], payout: [{ op: 'damage', n: 9 }], text: '피해 9', up: true, from: 'BAS_jab' },
    T: { instant: [], payout: [{ op: 'damage', n: 3 }], text: '피해 3', up: false, from: 'BAS_jab' },
    E: null,
  },
  hasEdgeFace: false, edgeFx: false,
};

test('계약 §4.4.1 coinView: 계약 예시(BAS_jab, 앞면 강화) 그대로', () => {
  const v = make().coinView({ inst: 'k1', id: 'BAS_jab', up: { H: 1, T: 0 }, merged: false });
  for (const [k, val] of Object.entries(EXAMPLE_VIEW)) assert.deepEqual(v[k], val, k);
});

test('계약 §4.4.1-5 coinView: 기본값 edge 2·trip 1·retain/vanish false, 누락 instant/payout 은 []', () => {
  const v = make().coinView({ id: 'CUR_lead_slug' });
  assert.equal(v.edge, 2);
  assert.equal(v.trip, 1);
  assert.equal(v.retain, false);
  assert.equal(v.vanish, false);
  assert.deepEqual(v.faces.H, { instant: [], payout: [], text: '없음', up: false, from: 'CUR_lead_slug' });
  assert.deepEqual(v.faces.T.instant, [{ op: 'trip', n: 1 }, { op: 'luck', n: -5 }]);
  assert.deepEqual(v.faces.T.payout, []);
  assert.equal(v.faces.E, null);
});

test('계약 §4.4.1-1 coinView: up 없음 = 원본 면', () => {
  const v = make().coinView({ id: 'BAS_shell' });
  assert.deepEqual(v.faces.H.payout, [{ op: 'block', n: 6 }]);
  assert.equal(v.faces.H.up, false);
  assert.equal(v.merged, false);
});

test('계약 §4.4.1-2 coinView: E 면 — 한쪽만 강화면 원본 E', () => {
  const v = make().coinView({ id: 'RAR_golden_edge', up: { H: 1, T: 0 } });
  assert.equal(v.hasEdgeFace, true);
  assert.deepEqual(v.faces.E, {
    instant: [{ op: 'mojo', n: 1 }], payout: [{ op: 'damage', n: 12 }, { op: 'block', n: 12 }],
    text: '피해 12·방어 12·모조 +1', up: false, from: 'RAR_golden_edge',
  });
  assert.deepEqual(v.faces.H.payout, [{ op: 'damage', n: 9 }]);
});

test('계약 §4.4.1-1·2 coinView: 양면 강화 시 up.E 를 키별 교체(up.E 에 없는 instant 는 원본 유지)', () => {
  const v = make().coinView({ id: 'RAR_golden_edge', up: { H: 1, T: 1 } });
  assert.deepEqual(v.faces.E, {
    instant: [{ op: 'mojo', n: 1 }], payout: [{ op: 'damage', n: 18 }, { op: 'block', n: 18 }],
    text: '피해 18·방어 18·모조 +1', up: true, from: 'RAR_golden_edge',
  });
});

test('계약 §4.4.1-5 coinView: edgeFx = hasEdgeFace ∨ edge > EDGE_BASE', () => {
  const c = make((raw) => { coinOf(raw, 'COM_streak_hammer').edge = 3; });
  assert.equal(c.coinView({ id: 'RAR_golden_edge' }).edgeFx, true);
  const v = c.coinView({ id: 'COM_streak_hammer' });
  assert.equal(v.hasEdgeFace, false);
  assert.equal(v.edgeFx, true);
  assert.equal(c.coinView({ id: 'BAS_jab' }).edgeFx, false);
});

test('계약 §4.4.1-3·§20 #11 coinView: merged → up.cost/heads/edge 로 덮어씀, 합성 보너스 +5/+3 은 넣지 않음', () => {
  const c = make((raw) => { Object.assign(coinOf(raw, 'BAS_jab').up, { cost: 0, heads: 60 }); });
  const m = c.coinView({ id: 'BAS_jab', up: { H: 1, T: 1 }, merged: true });
  assert.equal(m.merged, true);
  assert.equal(m.cost, 0);
  assert.equal(m.heads, 60);
  assert.equal(m.edge, 2);
  const u = c.coinView({ id: 'BAS_jab', up: { H: 1, T: 1 }, merged: false });
  assert.equal(u.cost, 1);
  assert.equal(u.heads, 50);
  const g = c.coinView({ id: 'RAR_golden_edge', up: { H: 1, T: 1 }, merged: true });
  assert.equal(g.heads, 50, 'up.heads 없으면 그대로(+5 없음)');
  assert.equal(g.edge, 20, '+3 없음');
});

test('계약 §4.4.1-4 coinView: swapped → 해석된 H·T 맞바꿈, heads 그대로', () => {
  const v = make().coinView({ id: 'BAS_jab', swapped: true });
  assert.deepEqual(v.faces.H.payout, [{ op: 'damage', n: 3 }]);
  assert.deepEqual(v.faces.T.payout, [{ op: 'damage', n: 6 }]);
  assert.equal(v.heads, 50);
  assert.equal(v.swapped, true);
});

test('계약 §4.4.1-4 coinView: swapped XOR swapAll', () => {
  const c = make();
  const all = c.coinView({ id: 'BAS_jab' }, { swapAll: true });
  assert.deepEqual(all.faces.H.payout, [{ op: 'damage', n: 3 }]);
  const both = c.coinView({ id: 'BAS_jab', swapped: true }, { swapAll: true });
  assert.deepEqual(both.faces.H.payout, [{ op: 'damage', n: 6 }]);
  assert.deepEqual(both.faces.T.payout, [{ op: 'damage', n: 3 }]);
});

test('계약 §4.4.1-1 coinView: faceFrom — 그 코인의 면(강화는 그 코인의 up), from = 그 코인 ID', () => {
  const c = make();
  const v = c.coinView({ id: 'BAS_jab', faceFrom: { H: 'BAS_shell' } });
  assert.deepEqual(v.faces.H.payout, [{ op: 'block', n: 6 }]);
  assert.equal(v.faces.H.from, 'BAS_shell');
  assert.equal(v.faces.T.from, 'BAS_jab');
  const up = c.coinView({ id: 'BAS_jab', up: { H: 1, T: 0 }, faceFrom: { H: 'BAS_shell' } });
  assert.deepEqual(up.faces.H, { instant: [], payout: [{ op: 'block', n: 9 }], text: '방어 9', up: true, from: 'BAS_shell' });
  assert.equal(up.id, 'BAS_jab');
  assert.equal(up.heads, 50);
});

test('계약 §4.4.1 coinView: 모르는 ID → UNKNOWN_ID, 입력 불변, JSON 직렬화 가능', () => {
  const c = make();
  assert.throws(() => c.coinView({ id: 'BAS_nope' }), { code: 'UNKNOWN_ID' });
  const inst = { inst: 'k3', id: 'RAR_golden_edge', up: { H: 1, T: 1 }, merged: true };
  const v = assertNotMutated(inst, (i) => c.coinView(i));
  assertJsonRoundTrip(v);
});

// =========================================================================================
// 수정자 합산 (계약 §4.5·§20 #16)
// =========================================================================================

test('계약 §4.5 aggregateModifiers([]): MODIFIER_DEFAULTS 의 모든 키(새 객체)', () => {
  const c = make();
  const m = c.aggregateModifiers([]);
  assert.deepEqual(m, MODIFIER_DEFAULTS);
  assert.deepEqual(Object.keys(m).sort(), [...MODIFIER_KEYS].sort());
  assert.notEqual(m, MODIFIER_DEFAULTS);
  assert.notEqual(m, c.aggregateModifiers([]), '호출마다 새 객체');
  assert.notEqual(m.rarityDelta, MODIFIER_DEFAULTS.rarityDelta);
});

test('계약 §4.5 sum: 숫자 키는 합(음수 포함), undefined·null 은 건너뜀', () => {
  const m = make().aggregateModifiers([{ luckBase: 10, calls: 1 }, undefined, { luckBase: -15, tripSafe: 1 }, null, { tripSafe: -1 }]);
  assert.equal(m.luckBase, -5);
  assert.equal(m.calls, 1);
  assert.equal(m.tripSafe, 0);
});

test('계약 §4.5 mul: bustDamagePct·damageTakenPct 는 100 에서 floor(acc×v/100) 연쇄', () => {
  const c = make();
  assert.equal(c.aggregateModifiers([{ bustDamagePct: 0 }, { bustDamagePct: 200 }]).bustDamagePct, 0);
  assert.equal(c.aggregateModifiers([{ bustDamagePct: 200 }, { bustDamagePct: 150 }]).bustDamagePct, 300);
  assert.equal(c.aggregateModifiers([{ damageTakenPct: 50 }, { damageTakenPct: 50 }]).damageTakenPct, 25);
  // 100×33/100 = 33 → floor(33×33/100) = floor(10.89) = 10
  assert.equal(c.aggregateModifiers([{ damageTakenPct: 33 }, { damageTakenPct: 33 }]).damageTakenPct, 10);
});

test('계약 §4.5 pct: keepBlockPct 합 후 [0,100]', () => {
  const c = make();
  assert.equal(c.aggregateModifiers([{ keepBlockPct: 50 }, { keepBlockPct: 30 }]).keepBlockPct, 80);
  assert.equal(c.aggregateModifiers([{ keepBlockPct: 50 }, { keepBlockPct: 70 }]).keepBlockPct, 100);
  assert.equal(c.aggregateModifiers([{ keepBlockPct: -20 }]).keepBlockPct, 0);
});

test('계약 §4.5 delta: rarityDelta 희귀도 키별 합', () => {
  const m = make().aggregateModifiers([{ rarityDelta: { common: -10, rare: 10 } }, { rarityDelta: { rare: 5 } }]);
  assert.deepEqual(m.rarityDelta, { common: -10, uncommon: 0, rare: 15 });
});

test('계약 §4.5 count: ignoreFirstVibe — true 는 1, 숫자는 그 값, 합', () => {
  const c = make();
  assert.equal(c.aggregateModifiers([{ ignoreFirstVibe: true }, { ignoreFirstVibe: 2 }]).ignoreFirstVibe, 3);
  assert.equal(c.aggregateModifiers([{ ignoreFirstVibe: true }]).ignoreFirstVibe, 1);
  assert.equal(c.aggregateModifiers([{ ignoreFirstVibe: false }]).ignoreFirstVibe, 0);
});

test('계약 §4.5 or: tiltImmune·noTrip·swapAllFaces·vibeReveal 논리합', () => {
  const m = make().aggregateModifiers([{ noTrip: false }, { noTrip: true }, { tiltImmune: false }, { vibeReveal: true }]);
  assert.equal(m.noTrip, true);
  assert.equal(m.tiltImmune, false);
  assert.equal(m.swapAllFaces, false);
  assert.equal(m.vibeReveal, true);
});

test('계약 §4.5 aggregateModifiers: 모르는 키 무시, 입력 불변', () => {
  const list = [{ luckBase: 5, laserEyes: 9 }, { rarityDelta: { rare: 1 } }];
  const m = assertNotMutated(list, (l) => make().aggregateModifiers(l));
  assert.ok(!('laserEyes' in m));
  assert.equal(m.luckBase, 5);
  assertJsonRoundTrip(m);
});

test('계약 §4.4 modifiersFor({}) = 기본값', () => {
  assert.deepEqual(make().modifiersFor({}), MODIFIER_DEFAULTS);
});

test('계약 §4.4 modifiersFor: 종족 수정자(SP_glim luckBase 10·calls 1)', () => {
  const m = make().modifiersFor({ speciesId: 'SP_glim' });
  assert.deepEqual(m, { ...MODIFIER_DEFAULTS, luckBase: 10, calls: 1 });
});

test('계약 §4.4 modifiersFor: 유물 수정자 합(mojo_jar + monks_calm)', () => {
  const m = make().modifiersFor({ speciesId: 'SP_glim', relics: ['REL_lucky_antenna', 'REL_mojo_jar', 'REL_monks_calm'] });
  assert.deepEqual(m, { ...MODIFIER_DEFAULTS, luckBase: 10, calls: 1, mojoPerTurn: 1, tripSafe: -1, noTrip: true, payoutBonus: 3 });
});

test('계약 §4.4·§11.6 modifiersFor: 도즈 1..dose 수정자 누적(도즈 4 tripSafe −1, 도즈 8 calls −1)', () => {
  const c = make();
  assert.equal(c.modifiersFor({ speciesId: 'SP_glim', dose: 3 }).tripSafe, 0);
  assert.equal(c.modifiersFor({ speciesId: 'SP_glim', dose: 4 }).tripSafe, -1);
  const m8 = c.modifiersFor({ speciesId: 'SP_glim', dose: 8 });
  assert.equal(m8.tripSafe, -1);
  assert.equal(m8.calls, 0); // 1 − 1
});

test('계약 §11.6 modifiersFor: 도즈 7 edgeBase 1 → edgeBonus += 1 − EDGE_BASE(2) = −1', () => {
  const c = make();
  assert.equal(c.modifiersFor({ dose: 6 }).edgeBonus, 0);
  assert.equal(c.modifiersFor({ dose: 7 }).edgeBonus, -1);
  assert.equal(c.modifiersFor({ dose: 10 }).edgeBonus, -1);
});

test('계약 §4.4 modifiersFor: extra 목록도 합산', () => {
  const m = make().modifiersFor({ speciesId: 'SP_glim', extra: [{ luckBase: 5 }, { maxHp: 7 }] });
  assert.equal(m.luckBase, 15);
  assert.equal(m.maxHp, 7);
});

test('계약 §4.4 modifiersFor: 모르는 종족·유물 → UNKNOWN_ID', () => {
  const c = make();
  assert.throws(() => c.modifiersFor({ speciesId: 'SP_nope' }), { code: 'UNKNOWN_ID' });
  assert.throws(() => c.modifiersFor({ relics: ['REL_nope'] }), { code: 'UNKNOWN_ID' });
});

// =========================================================================================
// 보상 풀 (계약 §4.4, RULES §13.3, §20 #51)
// =========================================================================================

test('RULES §13.3 rewardCoinPool(SP_glim): 공용 common/uncommon/rare + 종족 코인, 잠긴 코인 제외, coins.json 순', () => {
  assert.deepEqual(make().rewardCoinPool({ speciesId: 'SP_glim' }), {
    common: ['GLM_star_chart', 'COM_streak_hammer'], uncommon: ['UNC_mirror'], rare: ['RAR_third_eye'],
  });
});

test('RULES §13.3 rewardCoinPool: unlockedCoins 에 있으면 잠긴 코인 포함', () => {
  const p = make().rewardCoinPool({ speciesId: 'SP_glim', unlockedCoins: ['RAR_golden_edge'] });
  assert.deepEqual(p.rare, ['RAR_third_eye', 'RAR_golden_edge']);
});

test('RULES §13.3 rewardCoinPool: 기본·저주 코인은 절대 없음, speciesId null 이면 종족 코인 없음', () => {
  const p = make().rewardCoinPool({ speciesId: null });
  assert.deepEqual(p, { common: ['COM_streak_hammer'], uncommon: ['UNC_mirror'], rare: ['RAR_third_eye'] });
});

test('계약 §20 #51 rewardCoinPool: 종족 코인은 자기 rarity 버킷에', () => {
  const c = make((raw) => { coinOf(raw, 'GLM_star_chart').rarity = 'uncommon'; });
  const p = c.rewardCoinPool({ speciesId: 'SP_glim' });
  assert.deepEqual(p.common, ['COM_streak_hammer']);
  assert.deepEqual(p.uncommon, ['GLM_star_chart', 'UNC_mirror']);
});

test('RULES §13.3 rewardCoinPool: 다른 종족 전용 코인은 들어가지 않는다', () => {
  const c = make((raw) => {
    const s2 = structuredClone(glim(raw));
    s2.id = 'SP_moog';
    s2.pouch = [{ id: 'BAS_jab', count: 10 }];
    raw.relics.relics.push({ id: 'REL_spore_cap', name: 'x', kind: 'starter', species: 'SP_moog', text: '-', art: 'relic_insurance' });
    s2.relic = 'REL_spore_cap';
    raw.species.species.push(s2);
  });
  assert.deepEqual(c.rewardCoinPool({ speciesId: 'SP_moog' }).common, ['COM_streak_hammer']);
});

test('계약 §4.4 relicPool: kind 별, relics.json 순, 잠긴 유물은 해금 시에만', () => {
  const c = make((raw) => {
    relicOf(raw, 'REL_mojo_jar').unlock = { ach: 'ACH_first_flip' };
    raw.relics.relics.push({ id: 'REL_odd_ticket', name: 'x', kind: 'event', text: '-', art: 'relic_insurance' });
  });
  assert.deepEqual(c.relicPool({ kind: 'common' }), ['REL_insurance']);
  assert.deepEqual(c.relicPool({ kind: 'common', unlockedRelics: ['REL_mojo_jar'] }), ['REL_insurance', 'REL_mojo_jar']);
  assert.deepEqual(c.relicPool({ kind: 'boss' }), ['REL_monks_calm']);
  assert.deepEqual(c.relicPool({ kind: 'event' }), ['REL_odd_ticket']);
});

// =========================================================================================
// 검증 코드 (계약 §4.3, DATA_SCHEMA §12) — 픽스처를 한 군데씩 깨뜨린다
// =========================================================================================

test('계약 §4.3 MISSING_FILE: 필수 키 없음 / 최상위 모양 아님', () => {
  for (const k of ['coins', 'species', 'relics', 'items', 'enemies', 'bosses', 'events', 'acts']) {
    assertErr(check((raw) => { delete raw[k]; }), 'MISSING_FILE', k);
  }
  assertErr(check((raw) => { raw.coins = []; }), 'MISSING_FILE', 'coins');
  assertErr(check((raw) => { raw.items = { list: [] }; }), 'MISSING_FILE', 'items');
});

test('계약 §4.3 MISSING_FIELD: 코인 name 없음', () => {
  assertErr(check((raw) => { delete coinOf(raw, 'BAS_jab').name; }), 'MISSING_FIELD', 'coins', 'BAS_jab');
});

test('계약 §4.3 BAD_TYPE: 정수 자리에 실수·문자열', () => {
  assertErr(check((raw) => { coinOf(raw, 'BAS_jab').cost = 1.5; }), 'BAD_TYPE', 'coins', 'BAS_jab');
  assertErr(check((raw) => { enemyOf(raw, 'EN_slime_slot').hp = '24'; }), 'BAD_TYPE', 'enemies', 'EN_slime_slot');
});

test('계약 §4.3 BAD_ID_FORMAT: ID_RE 불일치', () => {
  assertErr(check((raw) => {
    const c = structuredClone(coinOf(raw, 'COM_streak_hammer'));
    c.id = 'COM-bad';
    raw.coins.coins.push(c);
  }), 'BAD_ID_FORMAT', 'coins', 'COM-bad');
  assertErr(check((raw) => { raw.items.items[0].id = 'itm_candy'; }), 'BAD_ID_FORMAT', 'items', 'itm_candy');
});

test('계약 §4.3 BAD_PREFIX: 코인 접두 ↔ rarity (COM_ 인데 uncommon)', () => {
  assertErr(check((raw) => { coinOf(raw, 'COM_streak_hammer').rarity = 'uncommon'; }), 'BAD_PREFIX', 'coins', 'COM_streak_hammer');
});

test('계약 §4.3 BAD_PREFIX: 종족 접두 코인 ↔ species (GLM_ 인데 species null)', () => {
  assertErr(check((raw) => { coinOf(raw, 'GLM_star_chart').species = null; }), 'BAD_PREFIX', 'coins', 'GLM_star_chart');
});

test('계약 §4.3 BAD_PREFIX: 적 접두 ↔ kind (EN_ 인데 elite, EL_ 인데 normal)', () => {
  assertErr(check((raw) => { enemyOf(raw, 'EN_slime_slot').kind = 'elite'; }), 'BAD_PREFIX', 'enemies', 'EN_slime_slot');
  assertErr(check((raw) => { enemyOf(raw, 'EL_moon_rabbit').kind = 'normal'; }), 'BAD_PREFIX', 'enemies', 'EL_moon_rabbit');
});

test('계약 §4.3 BAD_PREFIX: 파일별 접두(유물 REL_, 이벤트 EV_, 업적 ACH_)', () => {
  assertErr(check((raw) => {
    raw.relics.relics.push({ id: 'ART_odd', name: 'x', kind: 'common', text: '-', art: 'relic_insurance' });
  }), 'BAD_PREFIX', 'relics', 'ART_odd');
  assertErr(check((raw) => {
    const e = structuredClone(event0(raw));
    e.id = 'EVT_copy';
    raw.events.events.push(e);
  }), 'BAD_PREFIX', 'events', 'EVT_copy');
  assertErr(check((raw) => {
    raw.achievements.achievements.push({ id: 'AC_x', name: 'x', text: '-', icon: 'badge_first_flip', cond: { stat: 'tosses', op: '>=', value: 2, scope: 'run' } });
  }), 'BAD_PREFIX', 'achievements', 'AC_x');
});

test('계약 §4.3 DUPLICATE_ID: 같은 파일 안 중복', () => {
  assertErr(check((raw) => { raw.coins.coins.push(structuredClone(coinOf(raw, 'BAS_jab'))); }), 'DUPLICATE_ID', 'coins', 'BAS_jab');
  assertErr(check((raw) => { raw.items.items.push(structuredClone(raw.items.items[0])); }), 'DUPLICATE_ID', 'items', 'ITM_trip_candy');
});

test('계약 §4.3 DUPLICATE_ID: enemies ∪ bosses 중복', () => {
  const r = check((raw) => {
    const b = structuredClone(house(raw));
    b.id = 'EN_slime_slot';
    b.kind = 'normal';
    raw.bosses.bosses.push(b);
  });
  assert.equal(r.ok, false);
  assert.ok(has(r.errors, 'DUPLICATE_ID', undefined, 'EN_slime_slot'), JSON.stringify(r.errors.map((e) => e.code)));
});

test('계약 §4.3 UNKNOWN_REF: 종족 pouch 코인·시작 유물', () => {
  assertErr(check((raw) => { glim(raw).pouch[0].id = 'BAS_nope'; }), 'UNKNOWN_REF', 'species', 'SP_glim');
  assertErr(check((raw) => { glim(raw).relic = 'REL_nope'; }), 'UNKNOWN_REF', 'species', 'SP_glim');
});

test('계약 §4.3 UNKNOWN_REF: 인카운터 적·막 보스', () => {
  assertErr(check((raw) => { raw.enemies.encounters['2'] = { ...raw.enemies.encounters['2'], weak: [['EN_nope']] }; }), 'UNKNOWN_REF', 'enemies');
  assertErr(check((raw) => { raw.enemies.encounters['1'] = { ...raw.enemies.encounters['1'], boss: ['BOSS_nope'] }; }), 'UNKNOWN_REF', 'enemies');
});

test('계약 §4.3 UNKNOWN_REF: summon.enemy, 보스 party', () => {
  assertErr(check((raw) => {
    enemyOf(raw, 'EL_moon_rabbit').moves.call = { name: '부르기', effects: [{ op: 'summon', enemy: 'EN_nope' }] };
    enemyOf(raw, 'EL_moon_rabbit').ai.moves.push('call');
  }), 'UNKNOWN_REF', 'enemies', 'EL_moon_rabbit');
  assertErr(check((raw) => { house(raw).party = ['BOSS_nope']; }), 'UNKNOWN_REF', 'bosses', 'BOSS_the_house');
});

test('계약 §4.3 UNKNOWN_REF: addCoin.coin (단 "randomPool" 은 허용)', () => {
  assertErr(check((raw) => {
    coinOf(raw, 'BAS_penny').faces.H.instant.push({ op: 'addCoin', coin: 'COM_nope' });
  }), 'UNKNOWN_REF', 'coins', 'BAS_penny');
  const ok = check((raw) => {
    event0(raw).choices[1].effects.push({ op: 'addCoin', coin: 'randomPool', to: 'pouch' });
  });
  assert.equal(ok.ok, true, JSON.stringify(ok.errors));
});

test('계약 §4.3 UNKNOWN_REF: 런 op relic.id·item.id, 이벤트 combat.encounter', () => {
  assertErr(check((raw) => { event0(raw).choices[1].effects.push({ op: 'relic', kind: 'common', id: 'REL_nope' }); }), 'UNKNOWN_REF', 'events', 'EV_street_flipper');
  assertErr(check((raw) => { event0(raw).choices[1].effects.push({ op: 'item', id: 'ITM_nope' }); }), 'UNKNOWN_REF', 'events', 'EV_street_flipper');
  assertErr(check((raw) => { event0(raw).choices[1].effects.push({ op: 'combat', encounter: ['EN_nope'] }); }), 'UNKNOWN_REF', 'events', 'EV_street_flipper');
});

test('계약 §4.3 UNKNOWN_REF: unlock.ach, 업적 reward.id, 조건 hasRelic:<id>', () => {
  assertErr(check((raw) => { coinOf(raw, 'RAR_golden_edge').unlock = { ach: 'ACH_nope' }; }), 'UNKNOWN_REF', 'coins', 'RAR_golden_edge');
  assertErr(check((raw) => { raw.achievements.achievements[1].reward.id = 'RAR_nope'; }), 'UNKNOWN_REF', 'achievements', 'ACH_edge_10');
  assertErr(check((raw) => { event0(raw).choices[0].require = { var: 'hasRelic:REL_nope', op: '>=', value: 1 }; }), 'UNKNOWN_REF', 'events', 'EV_street_flipper');
});

test('계약 §4.3 BAD_TAG: TAGS 밖, 개수 ∉ [1,3]', () => {
  assertErr(check((raw) => { coinOf(raw, 'BAS_jab').tags = ['laser']; }), 'BAD_TAG', 'coins', 'BAS_jab');
  assertErr(check((raw) => { coinOf(raw, 'BAS_jab').tags = []; }), 'BAD_TAG', 'coins', 'BAS_jab');
  assertErr(check((raw) => { coinOf(raw, 'BAS_jab').tags = ['strike', 'guard', 'luck', 'trip']; }), 'BAD_TAG', 'coins', 'BAS_jab');
});

test('계약 §4.3 BAD_ENUM: rarity·relic kind·enemy size·addCoin to', () => {
  assertErr(check((raw) => { coinOf(raw, 'RAR_third_eye').rarity = 'legendary'; }), 'BAD_ENUM', 'coins', 'RAR_third_eye');
  assertErr(check((raw) => { relicOf(raw, 'REL_insurance').kind = 'mythic'; }), 'BAD_ENUM', 'relics', 'REL_insurance');
  assertErr(check((raw) => { enemyOf(raw, 'EN_drip_bat').size = 'huge'; }), 'BAD_ENUM', 'enemies', 'EN_drip_bat');
  assertErr(check((raw) => { coinOf(raw, 'BAS_penny').faces.T.instant.push({ op: 'addCoin', coin: 'BAS_jab', to: 'pocket' }); }), 'BAD_ENUM', 'coins', 'BAS_penny');
});

test('계약 §4.3 BAD_ENUM(수정자): MODIFIER_KEYS 밖 키', () => {
  assertErr(check((raw) => { relicOf(raw, 'REL_mojo_jar').modifiers.luckyBase = 3; }), 'BAD_ENUM', 'relics', 'REL_mojo_jar');
  assertErr(check((raw) => { glim(raw).modifiers.laser = 1; }), 'BAD_ENUM', 'species', 'SP_glim');
});

test('계약 §4.3 BAD_ENUM(업적): custom 이 CUSTOM_CONDS 밖, stat 이 RUN_STATS/ACCOUNT_STATS 밖', () => {
  assertErr(check((raw) => { raw.achievements.achievements[0].cond = { custom: 'moon_landing' }; }), 'BAD_ENUM', 'achievements', 'ACH_first_flip');
  assertErr(check((raw) => { raw.achievements.achievements[0].cond.stat = 'jumps'; }), 'BAD_ENUM', 'achievements', 'ACH_first_flip');
  const ok = check((raw) => { raw.achievements.achievements[0].cond = { custom: 'win_no_bust' }; });
  assert.equal(ok.ok, true, JSON.stringify(ok.errors));
});

test('계약 §4.3 BAD_RANGE: 코인 heads ∉ [20,80]', () => {
  assertErr(check((raw) => { coinOf(raw, 'COM_streak_hammer').heads = 81; }), 'BAD_RANGE', 'coins', 'COM_streak_hammer');
  assertErr(check((raw) => { coinOf(raw, 'COM_streak_hammer').heads = 19; }), 'BAD_RANGE', 'coins', 'COM_streak_hammer');
  for (const h of [20, 80]) assert.equal(check((raw) => { coinOf(raw, 'COM_streak_hammer').heads = h; }).ok, true, `heads ${h}`);
});

test('계약 §4.3 BAD_RANGE: 코인 cost ∉ [0,3], edge ∉ [0,50], trip ∉ [0,3]', () => {
  assertErr(check((raw) => { coinOf(raw, 'BAS_jab').cost = 4; }), 'BAD_RANGE', 'coins', 'BAS_jab');
  assertErr(check((raw) => { coinOf(raw, 'BAS_jab').cost = -1; }), 'BAD_RANGE', 'coins', 'BAS_jab');
  assertErr(check((raw) => { coinOf(raw, 'BAS_jab').edge = 51; }), 'BAD_RANGE', 'coins', 'BAS_jab');
  assertErr(check((raw) => { coinOf(raw, 'BAS_jab').trip = 4; }), 'BAD_RANGE', 'coins', 'BAS_jab');
  assert.equal(check((raw) => { Object.assign(coinOf(raw, 'BAS_jab'), { cost: 3, edge: 50, trip: 0 }); }).ok, true);
});

test('계약 §4.3 BAD_RANGE: 종족 maxHp ∉ [50,100], 소모품 price ∉ [40,60]', () => {
  assertErr(check((raw) => { glim(raw).maxHp = 101; }), 'BAD_RANGE', 'species', 'SP_glim');
  assertErr(check((raw) => { glim(raw).maxHp = 49; }), 'BAD_RANGE', 'species', 'SP_glim');
  assertErr(check((raw) => { raw.items.items[0].price = 61; }), 'BAD_RANGE', 'items', 'ITM_trip_candy');
  assertErr(check((raw) => { raw.items.items[0].price = 39; }), 'BAD_RANGE', 'items', 'ITM_trip_candy');
});

test('계약 §4.3 BAD_RANGE: chance.p ∉ (0,1)', () => {
  for (const p of [0, 1, 1.5]) assertErr(check((raw) => { event0(raw).choices[0].chance.p = p; }), 'BAD_RANGE', 'events', 'EV_street_flipper');
  assert.equal(check((raw) => { event0(raw).choices[0].chance.p = 0.01; }).ok, true);
});

test('계약 §4.3 BAD_RANGE: 인카운터 조합 길이 ∉ [1,3]', () => {
  assertErr(check((raw) => {
    raw.enemies.encounters['1'] = { ...raw.enemies.encounters['1'], strong: [['EN_slime_slot', 'EN_slime_slot', 'EN_drip_bat', 'EN_drip_bat']] };
  }), 'BAD_RANGE', 'enemies');
  assertErr(check((raw) => { raw.enemies.encounters['1'] = { ...raw.enemies.encounters['1'], weak: [[]] }; }), 'BAD_RANGE', 'enemies');
});

test('계약 §4.3 BAD_RANGE: scale.div < 1', () => {
  assertErr(check((raw) => { coinOf(raw, 'COM_streak_hammer').faces.H.payout[0].scale.div = 0; }), 'BAD_RANGE', 'coins', 'COM_streak_hammer');
});

test('계약 §4.3 UNKNOWN_OP', () => {
  assertErr(check((raw) => { coinOf(raw, 'BAS_jab').faces.H.payout.push({ op: 'explode', n: 3 }); }), 'UNKNOWN_OP', 'coins', 'BAS_jab');
});

test('계약 §4.3 UNKNOWN_STATUS', () => {
  assertErr(check((raw) => { coinOf(raw, 'BAS_jab').faces.H.payout.push({ op: 'apply', status: 'poison', n: 1 }); }), 'UNKNOWN_STATUS', 'coins', 'BAS_jab');
});

test('계약 §4.3 UNKNOWN_TARGET', () => {
  assertErr(check((raw) => { coinOf(raw, 'BAS_jab').faces.H.payout[0].target = 'everyone'; }), 'UNKNOWN_TARGET', 'coins', 'BAS_jab');
});

test('계약 §4.3 UNKNOWN_SCALE_SRC', () => {
  assertErr(check((raw) => { coinOf(raw, 'COM_streak_hammer').faces.H.payout[0].scale.by = 'moonPhase'; }), 'UNKNOWN_SCALE_SRC', 'coins', 'COM_streak_hammer');
});

test('계약 §4.3 UNKNOWN_COND_VAR: 모르는 var, 적 AI 전용 var 를 코인에서 사용', () => {
  const ifWith = (cond) => ({ op: 'if', cond, then: [{ op: 'damage', n: 1 }] });
  assertErr(check((raw) => { coinOf(raw, 'BAS_jab').faces.H.payout.push(ifWith({ var: 'moonPhase', op: '>=', value: 1 })); }), 'UNKNOWN_COND_VAR', 'coins', 'BAS_jab');
  assertErr(check((raw) => { coinOf(raw, 'BAS_jab').faces.H.payout.push(ifWith({ var: 'playerLuck', op: '>=', value: 1 })); }), 'UNKNOWN_COND_VAR', 'coins', 'BAS_jab');
  const ok = check((raw) => { coinOf(raw, 'BAS_jab').faces.H.payout.push(ifWith({ any: [{ var: 'streak', op: '>=', value: 2 }, { not: { var: 'hasFlag:met_dealer', op: '==', value: 1 } }] })); });
  assert.equal(ok.ok, true, JSON.stringify(ok.errors));
});

test('계약 §4.3 BAD_COND_OP', () => {
  assertErr(check((raw) => { event0(raw).choices[0].require.op = '=>'; }), 'BAD_COND_OP', 'events', 'EV_street_flipper');
});

test('계약 §4.3 BAD_PATTERN: PATTERN_RE ^[HTE]{1,6}$ 밖', () => {
  for (const p of ['HHX', 'HHHHHHH', '', 'hh']) {
    assertErr(check((raw) => {
      coinOf(raw, 'BAS_jab').faces.H.payout.push({ op: 'if', cond: { pattern: p }, then: [{ op: 'damage', n: 1 }] });
    }), 'BAD_PATTERN', 'coins', 'BAS_jab');
  }
  assert.equal(check((raw) => {
    coinOf(raw, 'BAS_jab').faces.H.payout.push({ op: 'if', cond: { pattern: 'HETHET' }, then: [{ op: 'damage', n: 1 }] });
  }).ok, true);
});

test('계약 §4.3 BAD_CONSUME: consume 불가 소스(streak)에 consume:true', () => {
  assertErr(check((raw) => { coinOf(raw, 'COM_streak_hammer').faces.H.payout[0].scale.consume = true; }), 'BAD_CONSUME', 'coins', 'COM_streak_hammer');
  assert.equal(check((raw) => {
    coinOf(raw, 'COM_streak_hammer').faces.H.payout[0].scale = { by: 'trip', mul: 2, consume: true };
  }).ok, true);
});

test('계약 §4.3 OP_STAGE: instant 에 damage(P 전용), if 내부까지 재귀', () => {
  assertErr(check((raw) => { coinOf(raw, 'BAS_penny').faces.H.instant.push({ op: 'damage', n: 3 }); }), 'OP_STAGE', 'coins', 'BAS_penny');
  assertErr(check((raw) => {
    coinOf(raw, 'BAS_penny').faces.H.instant.push({ op: 'if', cond: { var: 'luck', op: '>=', value: 10 }, then: [{ op: 'luck', n: 1 }], else: [{ op: 'block', n: 2 }] });
  }), 'OP_STAGE', 'coins', 'BAS_penny');
});

test('계약 §4.3 OP_STAGE: payout 에 런 op(relic)·draw(I) 금지, gold 허용', () => {
  assertErr(check((raw) => { coinOf(raw, 'BAS_jab').faces.H.payout.push({ op: 'relic', kind: 'common' }); }), 'OP_STAGE', 'coins', 'BAS_jab');
  assertErr(check((raw) => { coinOf(raw, 'BAS_jab').faces.H.payout.push({ op: 'draw', n: 1 }); }), 'OP_STAGE', 'coins', 'BAS_jab');
  assert.equal(check((raw) => { coinOf(raw, 'BAS_jab').faces.H.payout.push({ op: 'gold', n: 5 }); }).ok, true);
});

test('계약 §4.3 OP_STAGE: 적 행동(B)에 draw, 이벤트(R)에 damage', () => {
  assertErr(check((raw) => { enemyOf(raw, 'EN_slime_slot').moves.chip.effects.push({ op: 'draw', n: 1 }); }), 'OP_STAGE', 'enemies', 'EN_slime_slot');
  assertErr(check((raw) => { event0(raw).choices[1].effects.push({ op: 'damage', n: 5 }); }), 'OP_STAGE', 'events', 'EV_street_flipper');
  assert.equal(check((raw) => { event0(raw).choices[1].effects.push({ op: 'heal', n: 5 }, { op: 'loseHp', n: 2 }); }).ok, true);
});

test('계약 §5.6 OP_STAGE: manual(M = I + rewindTurn), 소모품(ITEM = I∪P)', () => {
  assertErr(check((raw) => {
    relicOf(raw, 'REL_insurance').manual = { label: 'x', perCombat: 1, effects: [{ op: 'damage', n: 5 }] };
  }), 'OP_STAGE', 'relics', 'REL_insurance');
  assert.equal(check((raw) => {
    relicOf(raw, 'REL_mojo_jar').manual = { label: 'x', perCombat: 1, effects: [{ op: 'rewindTurn' }, { op: 'flip', target: 'choose' }] };
  }).ok, true);
  assertErr(check((raw) => { raw.items.items[0].effects.push({ op: 'relic', kind: 'common' }); }), 'OP_STAGE', 'items', 'ITM_trip_candy');
  assert.equal(check((raw) => { raw.items.items[0].effects.push({ op: 'damage', n: 6 }, { op: 'block', n: 4 }); }).ok, true);
});

test('계약 §4.3 VISION_SHAPE: vision 이 instant 의 유일한 op 가 아님', () => {
  assertErr(check((raw) => { coinOf(raw, 'RAR_third_eye').faces.H.instant.push({ op: 'luck', n: 5 }); }), 'VISION_SHAPE', 'coins', 'RAR_third_eye');
});

test('계약 §4.3 VISION_SHAPE: instant 밖(payout)의 vision', () => {
  const r = check((raw) => {
    const c = coinOf(raw, 'RAR_third_eye');
    c.faces.H.payout = c.faces.H.instant;
    c.faces.H.instant = [];
  });
  assertErr(r, 'VISION_SHAPE', 'coins', 'RAR_third_eye');
});

test('계약 §4.3 VISION_SHAPE: 비전 트리거 on 이 비전 소유 불가(combatStart)', () => {
  assertErr(check((raw) => { coinOf(raw, 'RAR_third_eye').faces.H.instant[0].triggers[0].on = 'combatStart'; }), 'VISION_SHAPE', 'coins', 'RAR_third_eye');
});

test('계약 §4.3 BUST_OP: cancelBust·keepTable 은 beforeBust 트리거 안에서만', () => {
  assertErr(check((raw) => { relicOf(raw, 'REL_insurance').triggers[0].on = 'turnStart'; }), 'BUST_OP', 'relics', 'REL_insurance');
  assertErr(check((raw) => { raw.items.items[0].effects.push({ op: 'keepTable' }); }), 'BUST_OP', 'items', 'ITM_trip_candy');
  assert.equal(check((raw) => { relicOf(raw, 'REL_insurance').triggers[0].effects = [{ op: 'keepTable' }]; }).ok, true);
});

test('계약 §4.3 UNKNOWN_TRIGGER: on 이 표 밖', () => {
  assertErr(check((raw) => { relicOf(raw, 'REL_lucky_antenna').triggers[0].on = 'sunrise'; }), 'UNKNOWN_TRIGGER', 'relics', 'REL_lucky_antenna');
});

test('계약 §4.3 TRIGGER_OWNER: 유물에 적 전용 on, 적에 tossed, 종족에 edge', () => {
  assertErr(check((raw) => { relicOf(raw, 'REL_lucky_antenna').triggers[0].on = 'playerEdge'; }), 'TRIGGER_OWNER', 'relics', 'REL_lucky_antenna');
  assertErr(check((raw) => { house(raw).triggers[0].on = 'tossed'; }), 'TRIGGER_OWNER', 'bosses', 'BOSS_the_house');
  assertErr(check((raw) => { glim(raw).triggers = [{ on: 'edge', effects: [{ op: 'luck', n: 1 }] }]; }), 'TRIGGER_OWNER', 'species', 'SP_glim');
  assert.equal(check((raw) => {
    glim(raw).triggers = [{ on: 'streak', filter: { min: 3 }, oncePerTurn: true, effects: [{ op: 'mojo', n: 1 }] }];
  }).ok, true);
});

test('계약 §4.3 UP_SHAPE: up 키가 H,T,E,cost,heads,edge 밖 / 면 부분 키가 instant,payout,text 밖 / up.E 인데 faces.E 없음', () => {
  assertErr(check((raw) => { coinOf(raw, 'BAS_jab').up.X = { text: 'x' }; }), 'UP_SHAPE', 'coins', 'BAS_jab');
  assertErr(check((raw) => { coinOf(raw, 'BAS_jab').up.H.damage = 3; }), 'UP_SHAPE', 'coins', 'BAS_jab');
  assertErr(check((raw) => { coinOf(raw, 'BAS_jab').up.E = { text: 'x' }; }), 'UP_SHAPE', 'coins', 'BAS_jab');
  assert.equal(check((raw) => { Object.assign(coinOf(raw, 'BAS_jab').up, { cost: 0, heads: 55, edge: 4 }); }).ok, true);
});

test('계약 §4.3 CURSE_UP: 저주에 up, 저주에 species', () => {
  assertErr(check((raw) => { coinOf(raw, 'CUR_lead_slug').up = { T: { text: 'x' } }; }), 'CURSE_UP', 'coins', 'CUR_lead_slug');
  assertErr(check((raw) => { coinOf(raw, 'CUR_lead_slug').species = 'SP_glim'; }), 'CURSE_UP', 'coins', 'CUR_lead_slug');
});

test('계약 §4.3 FACE_MISSING: faces.T 없음, FaceDef 에 text 없음', () => {
  assertErr(check((raw) => { delete coinOf(raw, 'BAS_jab').faces.T; }), 'FACE_MISSING', 'coins', 'BAS_jab');
  assertErr(check((raw) => { delete coinOf(raw, 'BAS_jab').faces.H.text; }), 'FACE_MISSING', 'coins', 'BAS_jab');
});

test('계약 §4.3 POUCH_SIZE: 시작 주머니 합 ≠ 10', () => {
  assertErr(check((raw) => { glim(raw).pouch[0].count = 2; }), 'POUCH_SIZE', 'species', 'SP_glim');
  assertErr(check((raw) => { glim(raw).pouch[0].count = 4; }), 'POUCH_SIZE', 'species', 'SP_glim');
});

test('계약 §4.3 POUCH_COIN: 주머니 코인이 BAS_ 도 그 종족 접두도 아님', () => {
  assertErr(check((raw) => { glim(raw).pouch[1].id = 'COM_streak_hammer'; }), 'POUCH_COIN', 'species', 'SP_glim');
});

test('계약 §4.3 STARTER_RELIC: 종족 relic 이 starter 아님 / species 불일치 / starter 에 species 없음', () => {
  assertErr(check((raw) => { glim(raw).relic = 'REL_insurance'; }), 'STARTER_RELIC', 'species', 'SP_glim');
  assertErr(check((raw) => { relicOf(raw, 'REL_mojo_jar').kind = 'starter'; relicOf(raw, 'REL_mojo_jar').species = 'SP_moog'; glim(raw).relic = 'REL_mojo_jar'; }), 'STARTER_RELIC');
  assertErr(check((raw) => { delete relicOf(raw, 'REL_lucky_antenna').species; }), 'STARTER_RELIC');
});

test('계약 §4.3 AI_MOVE_MISSING: sequence·weighted·reactive 의 move 가 moves 에 없음, startIndex 범위 밖', () => {
  assertErr(check((raw) => { enemyOf(raw, 'EN_slime_slot').ai.moves = ['chip', 'nope']; }), 'AI_MOVE_MISSING', 'enemies', 'EN_slime_slot');
  assertErr(check((raw) => { enemyOf(raw, 'EN_slime_slot').ai.startIndex = 2; }), 'AI_MOVE_MISSING', 'enemies', 'EN_slime_slot');
  assertErr(check((raw) => { enemyOf(raw, 'EN_drip_bat').ai.moves[1].id = 'nope'; }), 'AI_MOVE_MISSING', 'enemies', 'EN_drip_bat');
  assertErr(check((raw) => { house(raw).ai.rules[0].move = 'nope'; }), 'AI_MOVE_MISSING', 'bosses', 'BOSS_the_house');
  assertErr(check((raw) => { house(raw).ai.fallback.phases[1].ai.moves.push('nope'); }), 'AI_MOVE_MISSING', 'bosses', 'BOSS_the_house');
  assert.equal(check((raw) => { enemyOf(raw, 'EN_slime_slot').ai.startIndex = 1; }).ok, true);
});

test('계약 §4.3 PHASE_LAST_UNTIL: phased 마지막 단계에 until', () => {
  assertErr(check((raw) => { house(raw).ai.fallback.phases[2].until = { var: 'hpPct', op: '<=', value: 5 }; }), 'PHASE_LAST_UNTIL', 'bosses', 'BOSS_the_house');
});

test('계약 §4.3 ACT_BOSSES: 막 boss 수 ∉ [1,2]', () => {
  assertErr(check((raw) => { raw.enemies.encounters['2'] = { ...raw.enemies.encounters['2'], boss: [] }; }), 'ACT_BOSSES', 'enemies');
  assertErr(check((raw) => {
    raw.enemies.encounters['2'] = { ...raw.enemies.encounters['2'], boss: ['BOSS_the_house', 'BOSS_the_house', 'BOSS_the_house'] };
  }), 'ACT_BOSSES', 'enemies');
});

test('계약 §4.3 ROW_TEMPLATES: 길이 ≠ rows−1, 이름 오류', () => {
  assertErr(check((raw) => { raw.acts.acts[0].rowTemplates.pop(); }), 'ROW_TEMPLATES', 'acts', 'ACT_1');
  assertErr(check((raw) => { raw.acts.acts[1].rowTemplates[2] = 'partyTime'; }), 'ROW_TEMPLATES', 'acts', 'ACT_2');
});

test('계약 §4.3 DOSE_SEQUENCE: 도즈 n 이 1~10 연속 아님', () => {
  assertErr(check((raw) => { raw.acts.doses.splice(4, 1); }), 'DOSE_SEQUENCE', 'acts');
  assertErr(check((raw) => { raw.acts.doses[9].n = 11; }), 'DOSE_SEQUENCE', 'acts');
});

// ---- 경고(warning): ok 는 유지 ----

test('계약 §4.3 MISSING_ASSET(warning): 매니페스트에 art 없음 → 경고만, ok 유지', () => {
  const r = check((raw) => { raw.assets_manifest.assets = raw.assets_manifest.assets.filter((a) => a.id !== 'alien_slime_slot'); });
  assert.equal(r.ok, true);
  assert.ok(has(r.warnings, 'MISSING_ASSET', 'enemies', 'EN_slime_slot'));
  assert.ok(!has(r.errors, 'MISSING_ASSET'));
});

test('계약 §4.3 MISSING_ASSET: 코인 art 는 art 자체 또는 _h·_t 둘 다 있으면 존재', () => {
  const base = validateContent(fixtureRaw());
  assert.ok(!has(base.warnings, 'MISSING_ASSET'), '픽스처는 _h/_t 엠블럼만으로 충분');
  const r = check((raw) => { raw.assets_manifest.assets = raw.assets_manifest.assets.filter((a) => a.id !== 'coin_bas_jab_t'); });
  assert.ok(has(r.warnings, 'MISSING_ASSET', 'coins', 'BAS_jab'));
  const r2 = check((raw) => {
    raw.assets_manifest.assets = raw.assets_manifest.assets.filter((a) => !a.id.startsWith('coin_bas_jab_'));
    raw.assets_manifest.assets.push({ id: 'coin_bas_jab', kind: 'coin', w: 32, h: 32, status: 'placeholder' });
  });
  assert.ok(!has(r2.warnings, 'MISSING_ASSET', 'coins', 'BAS_jab'));
});

test('계약 §4.3 MISSING_ASSET: 매니페스트가 없으면 에셋 검사 생략', () => {
  const r = check((raw) => { delete raw.assets_manifest; });
  assert.equal(r.ok, true);
  assert.ok(!has(r.warnings, 'MISSING_ASSET'));
});

test('계약 §4.3 COUNT(warning): 수량이 GDD 목표와 다르면 경고(픽스처 코인 9 ≠ 90), ok 유지', () => {
  const r = validateContent(fixtureRaw());
  assert.equal(r.ok, true);
  assert.ok(has(r.warnings, 'COUNT', 'coins'));
  assert.ok(!has(r.errors, 'COUNT'));
});

test('계약 §4.3 LUCK_RULE(warning): 단일 유물 |luckBase| > 15', () => {
  const r = check((raw) => { relicOf(raw, 'REL_mojo_jar').modifiers.luckBase = 16; });
  assert.equal(r.ok, true);
  assert.ok(has(r.warnings, 'LUCK_RULE', 'relics', 'REL_mojo_jar'));
  assert.ok(has(check((raw) => { relicOf(raw, 'REL_mojo_jar').modifiers.luckBase = -16; }).warnings, 'LUCK_RULE', 'relics', 'REL_mojo_jar'));
  assert.ok(!has(check((raw) => { relicOf(raw, 'REL_mojo_jar').modifiers.luckBase = 15; }).warnings, 'LUCK_RULE'));
});
