// save.js — 계약 §16, DATA_SCHEMA §11, 계약 §20 #34·#56.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_UNLOCKS, STAT_KEYS, createSave, validateSave, saveSize, migrateSave, mergeSaves, checkMonotonic,
  withRun, clearRun, touch, addCodex, setSettings, repairSave, storyGate, carryStory, STORY_GATE_CLEARS,
} from '../../src/shared/save.js';
import { SAVE_STAT_KEYS, MAX_SAVE_BYTES } from '../../src/shared/constants.js';
import { assertNotMutated, assertJsonRoundTrip } from '../helpers/index.js';

const TOP_KEYS = ['version', 'updatedAt', 'profile', 'unlocks', 'codex', 'achievements', 'records', 'stats', 'story', 'daily', 'run', 'settings'];
const ZERO_STATS = Object.fromEntries(SAVE_STAT_KEYS.map((k) => [k, 0]));
const DEFAULT_SETTINGS = {
  bgm: 0.6, sfx: 0.8, fastAnim: false, animSpeed: 1, reduceFx: false, fullscreen: false, scale: 'auto', colorAssist: false, showProb: true,
};

function errorAt(res, path, code) {
  return res.errors.some((e) => e.path === path && (code === undefined || e.code === code));
}
function invalid(mutate) {
  const s = createSave({ nick: '플리퍼', now: 1000, ageConfirmed: true });
  mutate(s);
  return validateSave(s);
}
// 내용이 채워진 세이브(병합·단조성 테스트용)
function richSave(now = 1000) {
  const s = createSave({ nick: 'a', now, ageConfirmed: true });
  s.unlocks.coins = ['RAR_golden_edge'];
  s.unlocks.doseMax = 2;
  s.codex.coins = ['BAS_jab', 'BAS_shell'];
  s.achievements = { ACH_first_flip: 500 };
  s.records = { SP_glim: { 0: { runs: 3, wins: 1, bestScore: 2310, bestTimeSec: 1890, bestFloor: 33 } } };
  s.stats = { ...ZERO_STATS, runs: 3, wins: 1, tosses: 412 };
  s.daily = { '2026-12-26': { score: 1800, outcome: 'defeat', floor: 21 } };
  return s;
}

// ---- 상수·생성 ----

test('계약 §16 DEFAULT_UNLOCKS: 기본 해금 값, 동결', () => {
  assert.deepEqual(DEFAULT_UNLOCKS, {
    species: ['SP_glim', 'SP_moog', 'SP_carapace', 'SP_zizi'], coins: [], relics: [], avatars: ['AV_default'], titles: [], doseMax: 0, daily: false,
  });
  assert.ok(Object.isFrozen(DEFAULT_UNLOCKS));
});

test('계약 §16 STAT_KEYS: constants SAVE_STAT_KEYS 14개와 같다', () => {
  assert.deepEqual([...STAT_KEYS], [...SAVE_STAT_KEYS]);
  assert.equal(STAT_KEYS.length, 14);
});

test('계약 §16 createSave: 기본값 전부(계약 JSON 예시 모양)', () => {
  const s = createSave({ nick: '플리퍼', now: 1766700000000, ageConfirmed: true });
  assert.deepEqual(s, {
    version: 2, updatedAt: 1766700000000,
    profile: { nick: '플리퍼', avatar: 'AV_default', createdAt: 1766700000000, ageConfirmed: true, title: null },
    unlocks: { species: ['SP_glim', 'SP_moog', 'SP_carapace', 'SP_zizi'], coins: [], relics: [], avatars: ['AV_default'], titles: [], doseMax: 0, daily: false },
    codex: { coins: [], relics: [], items: [], enemies: [], species: [] },
    achievements: {}, records: {}, stats: ZERO_STATS, story: { stage: 0, clears: { major: 0, challenge: 0 } }, daily: {}, run: null, settings: DEFAULT_SETTINGS,
  });
});

test('계약 §16 createSave(): 인자 생략 → nick "", now 0, ageConfirmed false', () => {
  const s = createSave();
  assert.equal(s.profile.nick, '');
  assert.equal(s.profile.ageConfirmed, false);
  assert.equal(s.updatedAt, 0);
  assert.equal(s.profile.createdAt, 0);
});

test('계약 §16 createSave: 최상위 키 정확히 12개, 검증 통과, JSON 왕복', () => {
  const s = createSave({ nick: 'x', now: 5 });
  assert.deepEqual(Object.keys(s).sort(), [...TOP_KEYS].sort());
  assert.deepEqual(validateSave(s), { ok: true, errors: [] });
  assertJsonRoundTrip(s);
});

test('계약 §16 createSave: 매번 새 객체(DEFAULT_UNLOCKS 와 배열을 공유하지 않음)', () => {
  const a = createSave();
  a.unlocks.species.push('SP_null');
  a.unlocks.avatars.push('AV_x');
  assert.deepEqual(createSave().unlocks.species, ['SP_glim', 'SP_moog', 'SP_carapace', 'SP_zizi']);
  assert.deepEqual(DEFAULT_UNLOCKS.avatars, ['AV_default']);
});

// ---- validateSave ----

test('계약 §16 validateSave: 객체가 아니면 ok:false (throw 없음)', () => {
  for (const bad of [null, undefined, 42, 'save', []]) {
    const r = validateSave(bad);
    assert.equal(r.ok, false);
    assert.ok(r.errors.length >= 1);
  }
});

test('계약 §16 validateSave: 최상위 키 누락 MISSING_KEY / 모르는 키 UNKNOWN_KEY', () => {
  const r1 = invalid((s) => delete s.codex);
  assert.equal(r1.ok, false);
  assert.ok(r1.errors.some((e) => e.code === 'MISSING_KEY'));
  const r2 = invalid((s) => { s.cheat = true; });
  assert.equal(r2.ok, false);
  assert.ok(r2.errors.some((e) => e.code === 'UNKNOWN_KEY'));
});

test('계약 §16 validateSave: version !== 2 → BAD_VERSION', () => {
  for (const v of [0, 1, 3, '2']) {
    const r = invalid((s) => { s.version = v; });
    assert.ok(r.errors.some((e) => e.code === 'BAD_VERSION'), String(v));
  }
});

test('계약 §16 validateSave: updatedAt 정수 ≥ 0', () => {
  assert.equal(invalid((s) => { s.updatedAt = -1; }).ok, false);
  assert.equal(invalid((s) => { s.updatedAt = 1.5; }).ok, false);
});

test('계약 §16 validateSave: profile — nick ≤ 24자, avatar ID_RE, title null|ID_RE, ageConfirmed bool', () => {
  assert.equal(invalid((s) => { s.profile.nick = 'a'.repeat(24); }).ok, true);
  assert.equal(invalid((s) => { s.profile.nick = 'a'.repeat(25); }).ok, false);
  assert.equal(invalid((s) => { s.profile.avatar = 'default'; }).ok, false);
  assert.equal(invalid((s) => { s.profile.title = 'TITLE_house_nightmare'; }).ok, true);
  assert.equal(invalid((s) => { s.profile.title = 'bad title'; }).ok, false);
  assert.equal(invalid((s) => { s.profile.ageConfirmed = 1; }).ok, false);
  assert.equal(invalid((s) => { s.profile.createdAt = -5; }).ok, false);
});

test('계약 §16 validateSave: unlocks.coins[3] 이 ID_RE 위반 → BAD_VALUE, path "unlocks.coins[3]"', () => {
  const r = invalid((s) => { s.unlocks.coins = ['RAR_a', 'RAR_b', 'RAR_c', 'not-an-id']; });
  assert.equal(r.ok, false);
  assert.ok(errorAt(r, 'unlocks.coins[3]', 'BAD_VALUE'), JSON.stringify(r.errors));
});

test('계약 §16 validateSave: unlocks 중복 원소 → BAD_VALUE', () => {
  const r = invalid((s) => { s.unlocks.relics = ['REL_a', 'REL_a']; });
  assert.equal(r.ok, false);
  assert.ok(r.errors.some((e) => e.code === 'BAD_VALUE'));
});

test('계약 §16 validateSave: 목록 상한 초과 → TOO_MANY (coins 257, species 17)', () => {
  const ids = (p, n) => Array.from({ length: n }, (_, i) => `${p}_c${i}`);
  assert.equal(invalid((s) => { s.unlocks.coins = ids('COM', 256); }).ok, true);
  const r = invalid((s) => { s.unlocks.coins = ids('COM', 257); });
  assert.ok(r.errors.some((e) => e.code === 'TOO_MANY'));
  const r2 = invalid((s) => { s.unlocks.species = ids('SP', 17); });
  assert.ok(r2.errors.some((e) => e.code === 'TOO_MANY'));
});

test('계약 §16 validateSave: doseMax 0~10 정수(BAD_RANGE), daily bool', () => {
  assert.equal(invalid((s) => { s.unlocks.doseMax = 10; }).ok, true);
  const r = invalid((s) => { s.unlocks.doseMax = 11; });
  assert.ok(errorAt(r, 'unlocks.doseMax', 'BAD_RANGE'), JSON.stringify(r.errors));
  assert.equal(invalid((s) => { s.unlocks.doseMax = -1; }).ok, false);
  assert.equal(invalid((s) => { s.unlocks.daily = 'yes'; }).ok, false);
});

test('계약 §16 validateSave: codex 각 목록 ≤ 512 · ID_RE', () => {
  assert.equal(invalid((s) => { s.codex.enemies = ['EN_slime_slot']; }).ok, true);
  assert.equal(invalid((s) => { s.codex.enemies = ['slime']; }).ok, false);
  assert.equal(invalid((s) => { s.codex.coins = Array.from({ length: 513 }, (_, i) => `COM_c${i}`); }).ok, false);
});

test('계약 §16 validateSave: achievements 키 ID_RE, 값 정수 ≥ 0', () => {
  assert.equal(invalid((s) => { s.achievements = { ACH_first_flip: 0 }; }).ok, true);
  assert.equal(invalid((s) => { s.achievements = { ACH_first_flip: -1 }; }).ok, false);
  assert.equal(invalid((s) => { s.achievements = { first: 5 }; }).ok, false);
  assert.equal(invalid((s) => { s.achievements = { ACH_x: 1.5 }; }).ok, false);
});

test('계약 §16 validateSave: records — wins ≤ runs, path "records.SP_glim.0.wins"', () => {
  const r = invalid((s) => { s.records = { SP_glim: { 0: { runs: 1, wins: 2, bestScore: 0, bestTimeSec: null, bestFloor: 0 } } }; });
  assert.equal(r.ok, false);
  assert.ok(errorAt(r, 'records.SP_glim.0.wins'), JSON.stringify(r.errors));
});

test('계약 §16 validateSave: records 키 ^SP_, 도즈 키 "0"~"10", bestTimeSec 정수|null', () => {
  const rec = { runs: 1, wins: 1, bestScore: 10, bestTimeSec: null, bestFloor: 3 };
  assert.equal(invalid((s) => { s.records = { SP_glim: { 10: rec } }; }).ok, true);
  assert.equal(invalid((s) => { s.records = { SP_glim: { 11: rec } }; }).ok, false);
  assert.equal(invalid((s) => { s.records = { glim: { 0: rec } }; }).ok, false);
  assert.equal(invalid((s) => { s.records = { SP_glim: { 0: { ...rec, bestTimeSec: 1.5 } } }; }).ok, false);
  assert.equal(invalid((s) => { s.records = { SP_glim: { 0: { ...rec, bestScore: -1 } } }; }).ok, false);
});

test('계약 §16 validateSave: stats 키 = STAT_KEYS 정확히, 값 정수 ≥ 0', () => {
  assert.equal(invalid((s) => { delete s.stats.playSec; }).ok, false);
  assert.equal(invalid((s) => { s.stats.extra = 1; }).ok, false);
  assert.equal(invalid((s) => { s.stats.tosses = -1; }).ok, false);
  assert.equal(invalid((s) => { s.stats.tosses = 0.5; }).ok, false);
});

test('계약 §16 validateSave: daily 키 YYYY-MM-DD, 값 {score, outcome victory|defeat, floor}', () => {
  assert.equal(invalid((s) => { s.daily = { '2026-12-26': { score: 1, outcome: 'victory', floor: 0 } }; }).ok, true);
  assert.equal(invalid((s) => { s.daily = { '2026/12/26': { score: 1, outcome: 'victory', floor: 0 } }; }).ok, false);
  assert.equal(invalid((s) => { s.daily = { '2026-12-26': { score: 1, outcome: 'draw', floor: 0 } }; }).ok, false);
  assert.equal(invalid((s) => { s.daily = { '2026-12-26': { score: -1, outcome: 'defeat', floor: 0 } }; }).ok, false);
});

test('계약 §16 validateSave: daily 400개까지', () => {
  const daily = {};
  const base = Date.UTC(2026, 0, 1);
  for (let i = 0; i < 401; i++) daily[new Date(base + i * 86400000).toISOString().slice(0, 10)] = { score: 0, outcome: 'defeat', floor: 0 };
  assert.equal(invalid((s) => { s.daily = daily; }).ok, false);
  const k = Object.keys(daily)[0];
  delete daily[k];
  assert.equal(invalid((s) => { s.daily = daily; }).ok, true);
});

test('계약 §16 validateSave: run — null 또는 {v:숫자, seed:문자열, speciesId:문자열, …}', () => {
  assert.equal(invalid((s) => { s.run = { v: 1, seed: '12345', speciesId: 'SP_glim', act: 1 }; }).ok, true);
  assert.equal(invalid((s) => { s.run = { v: 1, speciesId: 'SP_glim' }; }).ok, false);
  assert.equal(invalid((s) => { s.run = { v: 1, seed: 12345, speciesId: 'SP_glim' }; }).ok, false);
  assert.equal(invalid((s) => { s.run = 'run'; }).ok, false);
});

test('계약 §16·§20 #34 validateSave: settings 범위(animSpeed ∈ {1,1.5,2,3}, scale ∈ {auto,2,3,4}, 음량 0~1)', () => {
  assert.equal(invalid((s) => { s.settings.animSpeed = 1.5; }).ok, true);
  assert.equal(invalid((s) => { s.settings.animSpeed = 7; }).ok, false);
  assert.equal(invalid((s) => { s.settings.scale = 3; }).ok, true);
  assert.equal(invalid((s) => { s.settings.scale = 5; }).ok, false);
  assert.equal(invalid((s) => { s.settings.bgm = 1.2; }).ok, false);
  assert.equal(invalid((s) => { s.settings.sfx = -0.1; }).ok, false);
  assert.equal(invalid((s) => { s.settings.showProb = 'yes'; }).ok, false);
});

test('계약 §16 validateSave: saveSize > MAX_SAVE_BYTES → TOO_LARGE, path ""', () => {
  const r = invalid((s) => { s.run = { v: 1, seed: '1', speciesId: 'SP_glim', pad: 'x'.repeat(MAX_SAVE_BYTES) }; });
  assert.equal(r.ok, false);
  assert.ok(errorAt(r, '', 'TOO_LARGE'), JSON.stringify(r.errors.slice(0, 3)));
});

test('계약 §16 validateSave: 입력 불변', () => {
  const s = richSave();
  assertNotMutated(s, validateSave);
});

// ---- saveSize ----

test('계약 §16 saveSize: JSON 의 UTF-8 바이트 수(한글 3바이트)', () => {
  // '{"a":"플"}' = 9문자: ASCII 8 + '플'(3바이트) = 11
  assert.equal(saveSize({ a: '플' }), 11);
  const s = createSave({ nick: '플리퍼' });
  assert.equal(saveSize(s), new TextEncoder().encode(JSON.stringify(s)).length);
});

// ---- migrateSave ----

test('계약 §16 migrateSave: 객체 아님 → BAD_SAVE', () => {
  for (const bad of [null, 'x', 3, undefined]) assert.throws(() => migrateSave(bad), { code: 'BAD_SAVE' }, String(bad));
});

test('계약 §16 migrateSave: version > SAVE_VERSION → FUTURE_VERSION', () => {
  const s = createSave();
  s.version = 3;
  assert.throws(() => migrateSave(s), { code: 'FUTURE_VERSION' });
});

test('계약 §16 migrateSave: version 없음 → 누락 키 기본값으로 v2, 모르는 최상위 키 버림, 있는 값 보존', () => {
  const old = { profile: { nick: '옛닉' }, stats: { runs: 4 }, legacyThing: 1 };
  const m = migrateSave(old);
  assert.equal(m.version, 2);
  assert.equal(m.profile.nick, '옛닉');
  assert.equal(m.profile.avatar, 'AV_default');
  assert.equal(m.stats.runs, 4);
  assert.equal(m.stats.tosses, 0);
  assert.ok(!('legacyThing' in m));
  assert.deepEqual(Object.keys(m).sort(), [...TOP_KEYS].sort());
  assert.deepEqual(m.settings, DEFAULT_SETTINGS);
  assert.equal(validateSave(m).ok, true, JSON.stringify(validateSave(m).errors));
});

test('계약 §16 migrateSave: version 0 도 v2 로 채운다', () => {
  const m = migrateSave({ version: 0 });
  assert.equal(m.version, 2);
  assert.equal(validateSave(m).ok, true);
});

test('계약 §16·§20 #34 migrateSave: v1 에 settings.animSpeed 없으면 1', () => {
  const s = v1Save();
  delete s.settings.animSpeed;
  const m = migrateSave(s);
  assert.equal(m.settings.animSpeed, 1);
  const s2 = createSave();
  s2.settings.animSpeed = 2;
  assert.equal(migrateSave(s2).settings.animSpeed, 2);
});

test('계약 §16 migrateSave: 깊은 복사(입력 불변, 같은 참조 공유 없음)', () => {
  const s = richSave();
  const m = assertNotMutated(s, migrateSave);
  assert.deepEqual(m, s);
  assert.notEqual(m, s);
  m.unlocks.coins.push('RAR_zzz');
  assert.deepEqual(s.unlocks.coins, ['RAR_golden_edge']);
});

// ---- mergeSaves ----

test('계약 §16 mergeSaves: 기준 = updatedAt 큰 쪽 — run·settings·profile 은 기준 값', () => {
  const a = richSave(1000);
  const b = createSave({ nick: 'b', now: 2000 });
  b.settings.bgm = 0.1;
  b.run = { v: 1, seed: '9', speciesId: 'SP_moog' };
  const m = mergeSaves(a, b);
  assert.equal(m.profile.nick, 'b');
  assert.equal(m.settings.bgm, 0.1);
  assert.deepEqual(m.run, b.run);
  assert.equal(m.updatedAt, 2000);
  const m2 = mergeSaves(b, a);
  assert.equal(m2.profile.nick, 'b');
});

test('계약 §16 mergeSaves: updatedAt 같으면 a 가 기준', () => {
  const a = createSave({ nick: 'A', now: 5 });
  const b = createSave({ nick: 'B', now: 5 });
  assert.equal(mergeSaves(a, b).profile.nick, 'A');
  assert.equal(mergeSaves(b, a).profile.nick, 'B');
});

test('계약 §16 mergeSaves: unlocks 목록 합집합(기준 순서 뒤에 나머지), doseMax max, daily OR', () => {
  const a = createSave({ now: 1 });
  a.unlocks.coins = ['RAR_a', 'RAR_b'];
  a.unlocks.doseMax = 4;
  a.unlocks.daily = true;
  const b = createSave({ now: 2 });
  b.unlocks.coins = ['RAR_c', 'RAR_a'];
  b.unlocks.doseMax = 1;
  const m = mergeSaves(a, b);
  assert.deepEqual(m.unlocks.coins, ['RAR_c', 'RAR_a', 'RAR_b']);
  assert.equal(m.unlocks.doseMax, 4);
  assert.equal(m.unlocks.daily, true);
});

test('계약 §16 mergeSaves: codex 합집합, achievements 키 합집합·작은 타임스탬프', () => {
  const a = createSave({ now: 1 });
  a.codex.coins = ['BAS_jab'];
  a.achievements = { ACH_a: 300, ACH_b: 100 };
  const b = createSave({ now: 2 });
  b.codex.coins = ['BAS_shell', 'BAS_jab'];
  b.achievements = { ACH_a: 200, ACH_c: 400 };
  const m = mergeSaves(a, b);
  assert.deepEqual([...m.codex.coins].sort(), ['BAS_jab', 'BAS_shell']);
  assert.deepEqual(m.achievements, { ACH_a: 200, ACH_b: 100, ACH_c: 400 });
});

test('계약 §16·§20 #56 mergeSaves: records 키별 max, bestTimeSec 은 null 아닌 값 중 min', () => {
  const a = createSave({ now: 1 });
  a.records = { SP_glim: { 0: { runs: 5, wins: 1, bestScore: 900, bestTimeSec: null, bestFloor: 20 } } };
  const b = createSave({ now: 2 });
  b.records = {
    SP_glim: { 0: { runs: 3, wins: 2, bestScore: 1200, bestTimeSec: 1500, bestFloor: 10 } },
    SP_moog: { 1: { runs: 1, wins: 0, bestScore: 5, bestTimeSec: null, bestFloor: 2 } },
  };
  const m = mergeSaves(a, b);
  assert.deepEqual(m.records.SP_glim['0'], { runs: 5, wins: 2, bestScore: 1200, bestTimeSec: 1500, bestFloor: 20 });
  assert.deepEqual(m.records.SP_moog['1'], { runs: 1, wins: 0, bestScore: 5, bestTimeSec: null, bestFloor: 2 });
  b.records.SP_glim['0'].bestTimeSec = 1600;
  a.records.SP_glim['0'].bestTimeSec = 1400;
  assert.equal(mergeSaves(a, b).records.SP_glim['0'].bestTimeSec, 1400);
});

test('계약 §20 #56 mergeSaves: stats 키별 max(합 아님)', () => {
  const a = createSave({ now: 1 });
  a.stats = { ...ZERO_STATS, runs: 10, tosses: 50 };
  const b = createSave({ now: 2 });
  b.stats = { ...ZERO_STATS, runs: 7, tosses: 80, gold: 9 };
  assert.deepEqual(mergeSaves(a, b).stats, { ...ZERO_STATS, runs: 10, tosses: 80, gold: 9 });
});

test('계약 §16 mergeSaves: daily 날짜 합집합, 둘 다 있으면 score 큰 쪽', () => {
  const a = createSave({ now: 1 });
  a.daily = { '2026-12-25': { score: 5, outcome: 'defeat', floor: 3 }, '2026-12-26': { score: 900, outcome: 'victory', floor: 34 } };
  const b = createSave({ now: 2 });
  b.daily = { '2026-12-26': { score: 100, outcome: 'defeat', floor: 9 }, '2026-12-27': { score: 7, outcome: 'defeat', floor: 4 } };
  const m = mergeSaves(a, b);
  assert.deepEqual(m.daily, {
    '2026-12-25': { score: 5, outcome: 'defeat', floor: 3 },
    '2026-12-26': { score: 900, outcome: 'victory', floor: 34 },
    '2026-12-27': { score: 7, outcome: 'defeat', floor: 4 },
  });
});

test('계약 §16 mergeSaves: ageConfirmed = a∨b, createdAt = 0 아닌 값 중 min', () => {
  const a = createSave({ now: 500, ageConfirmed: true });
  const b = createSave({ now: 900, ageConfirmed: false });
  const m = mergeSaves(a, b);
  assert.equal(m.profile.ageConfirmed, true);
  assert.equal(m.profile.createdAt, 500);
  const z = createSave({ now: 0 });
  z.updatedAt = 1000;
  assert.equal(mergeSaves(z, b).profile.createdAt, 900);
});

test('계약 §16 mergeSaves: 입력 불변, 결과 검증 통과·JSON 왕복', () => {
  const a = richSave(1000);
  const b = richSave(2000);
  b.unlocks.coins = ['RAR_house_key'];
  const m = assertNotMutated(a, () => assertNotMutated(b, () => mergeSaves(a, b)));
  assert.equal(validateSave(m).ok, true, JSON.stringify(validateSave(m).errors));
  assertJsonRoundTrip(m);
});

test('계약 §16 mergeSaves: 결과는 두 입력 모두에 대해 단조(checkMonotonic ok)', () => {
  const a = richSave(1000);
  const b = createSave({ now: 3000 });
  b.stats = { ...ZERO_STATS, runs: 9 };
  b.records = { SP_moog: { 2: { runs: 1, wins: 1, bestScore: 50, bestTimeSec: 2000, bestFloor: 34 } } };
  const m = mergeSaves(a, b);
  assert.equal(checkMonotonic(a, m).ok, true, JSON.stringify(checkMonotonic(a, m).errors));
  assert.equal(checkMonotonic(b, m).ok, true, JSON.stringify(checkMonotonic(b, m).errors));
});

// ---- checkMonotonic ----

function monoCodes(prev, mutate) {
  const next = structuredClone(prev);
  mutate(next);
  return checkMonotonic(prev, next);
}

test('계약 §16 checkMonotonic: prev null → ok, 동일 → ok, 증가 → ok', () => {
  const s = richSave();
  assert.equal(checkMonotonic(null, s).ok, true);
  assert.equal(checkMonotonic(s, structuredClone(s)).ok, true);
  const r = monoCodes(s, (n) => {
    n.stats.tosses += 5;
    n.unlocks.coins.push('RAR_house_key');
    n.records.SP_glim['0'].bestTimeSec = 1000;
    n.daily['2026-12-27'] = { score: 1, outcome: 'defeat', floor: 1 };
  });
  assert.deepEqual(r, { ok: true, errors: [] });
});

test('계약 §16 checkMonotonic: UNLOCK_REMOVED (목록 항목 삭제·doseMax 감소·daily true→false)', () => {
  const s = richSave();
  s.unlocks.daily = true;
  for (const mut of [(n) => { n.unlocks.coins = []; }, (n) => { n.unlocks.doseMax = 1; }, (n) => { n.unlocks.daily = false; }, (n) => { n.unlocks.species.pop(); }]) {
    const r = monoCodes(s, mut);
    assert.equal(r.ok, false);
    assert.ok(r.errors.some((e) => e.code === 'UNLOCK_REMOVED'), JSON.stringify(r.errors));
  }
});

test('계약 §16 checkMonotonic: CODEX_REMOVED / ACH_REMOVED / DAILY_REMOVED', () => {
  const s = richSave();
  assert.ok(monoCodes(s, (n) => { n.codex.coins = ['BAS_jab']; }).errors.some((e) => e.code === 'CODEX_REMOVED'));
  assert.ok(monoCodes(s, (n) => { n.achievements = {}; }).errors.some((e) => e.code === 'ACH_REMOVED'));
  assert.ok(monoCodes(s, (n) => { n.daily = {}; }).errors.some((e) => e.code === 'DAILY_REMOVED'));
});

test('계약 §16 checkMonotonic: RECORD_DECREASED (runs·wins·bestScore·bestFloor 감소, bestTimeSec 증가·null 화)', () => {
  const s = richSave();
  const muts = [
    (n) => { n.records.SP_glim['0'].runs = 2; },
    (n) => { n.records.SP_glim['0'].wins = 0; },
    (n) => { n.records.SP_glim['0'].bestScore = 100; },
    (n) => { n.records.SP_glim['0'].bestFloor = 1; },
    (n) => { n.records.SP_glim['0'].bestTimeSec = 2000; },
    (n) => { n.records.SP_glim['0'].bestTimeSec = null; },
  ];
  for (const mut of muts) {
    const r = monoCodes(s, mut);
    assert.ok(r.errors.some((e) => e.code === 'RECORD_DECREASED'), String(mut));
  }
});

test('계약 §16 checkMonotonic: STAT_DECREASED', () => {
  const r = monoCodes(richSave(), (n) => { n.stats.tosses = 1; });
  assert.equal(r.ok, false);
  assert.ok(r.errors.some((e) => e.code === 'STAT_DECREASED'));
});

test('계약 §16 checkMonotonic: run·settings·profile 변경은 단조성과 무관', () => {
  const r = monoCodes(richSave(), (n) => {
    n.run = null;
    n.settings.bgm = 0;
    n.profile.nick = 'new';
  });
  assert.equal(r.ok, true);
});

// ---- withRun / clearRun / touch / addCodex / setSettings ----

test('계약 §16 withRun / clearRun / touch: run 설정·해제, updatedAt = now, 입력 불변', () => {
  const s = createSave({ now: 1 });
  const run = { v: 1, seed: '42', speciesId: 'SP_glim' };
  const a = assertNotMutated(s, (x) => withRun(x, run, 10));
  assert.deepEqual(a.run, run);
  assert.equal(a.updatedAt, 10);
  const b = assertNotMutated(a, (x) => clearRun(x, 20));
  assert.equal(b.run, null);
  assert.equal(b.updatedAt, 20);
  const c = assertNotMutated(b, (x) => touch(x, 30));
  assert.equal(c.updatedAt, 30);
  assert.deepEqual({ ...c, updatedAt: 20 }, b);
});

test('계약 §16 addCodex: 합집합(기존 순서 유지, 중복 없음), 생략 카테고리 그대로', () => {
  const s = createSave();
  s.codex.coins = ['BAS_jab', 'BAS_shell'];
  const n = assertNotMutated(s, (x) => addCodex(x, { coins: ['BAS_shell', 'COM_x', 'COM_x'], enemies: ['EN_slime_slot'] }));
  assert.deepEqual(n.codex.coins, ['BAS_jab', 'BAS_shell', 'COM_x']);
  assert.deepEqual(n.codex.enemies, ['EN_slime_slot']);
  assert.deepEqual(n.codex.relics, []);
  assert.deepEqual(addCodex(s).codex, s.codex);
});

test('계약 §16 setSettings: 패치 병합, updatedAt = now, 입력 불변', () => {
  const s = createSave({ now: 1 });
  const n = assertNotMutated(s, (x) => setSettings(x, { bgm: 0.2, animSpeed: 2 }, 50));
  assert.deepEqual(n.settings, { ...DEFAULT_SETTINGS, bgm: 0.2, animSpeed: 2 });
  assert.equal(n.updatedAt, 50);
});

test('계약 §16 setSettings: 모르는 키 → BAD_ARG', () => {
  assert.throws(() => setSettings(createSave(), { volume: 1 }, 1), { code: 'BAD_ARG' });
});

test('repairSave: 부분 손상 → 살릴 수 있는 섹션은 유지하고 유효한 세이브를 돌려준다', () => {
  const s = richSave(500);
  const bad = JSON.parse(JSON.stringify(s));
  bad.stats.runs = 'x';
  bad.codex.coins = ['BAS_jab', '???', 'BAS_jab'];
  bad.settings.bgm = 7;
  bad.unlocks.species = ['SP_glim', 'SP_moog', 'not an id'];
  const r = repairSave(bad, 999);
  assert.ok(r);
  assert.equal(validateSave(r.save).ok, true);
  assert.equal(r.save.updatedAt, 500);
  assert.deepEqual(r.save.codex.coins, ['BAS_jab']);
  assert.deepEqual(r.save.unlocks.species, ['SP_glim', 'SP_moog']);
  assert.equal(r.save.settings.bgm, DEFAULT_SETTINGS.bgm, '범위를 벗어난 설정은 기본값');
  assert.equal(r.save.stats.runs, 0);
  assert.equal(r.save.unlocks.doseMax, 2, '멀쩡한 필드는 그대로');
  assert.ok(r.dropped.includes('stats.runs') && r.dropped.includes('settings.bgm'));
});

test('repairSave: 객체가 아니거나 미래 버전은 null, 정상 세이브는 그대로(dropped 없음)', () => {
  assert.equal(repairSave(null), null);
  assert.equal(repairSave('abc'), null);
  assert.equal(repairSave([]), null);
  assert.equal(repairSave({ version: 999 }), null);
  const s = richSave(7);
  const r = repairSave(s, 1);
  assert.deepEqual(r.save, s);
  assert.deepEqual(r.dropped, []);
});

test('repairSave: v0(버전 없음)·필드 누락도 복구, 입력 불변', () => {
  const v0 = { updatedAt: 321, codex: { coins: ['BAS_jab'] } };
  const r = assertNotMutated(v0, (x) => repairSave(x, 5));
  assert.equal(validateSave(r.save).ok, true);
  assert.deepEqual(r.save.codex.coins, ['BAS_jab']);
});


// ---- SAVE1: story 메타(세이브 v2) ----

// v1 모양 세이브(story 없음, version 1)
function v1Save(wins = 0, now = 1000) {
  const s = createSave({ nick: 'a', now, ageConfirmed: true });
  delete s.story;
  s.version = 1;
  s.stats.wins = wins;
  s.stats.runs = wins + 2;
  return s;
}
const story = (major, challenge = 0, stage = 0) => ({ stage, clears: { major, challenge } });

test('SAVE1 createSave: story 기본값 stage 0, clears 0/0, 새 객체', () => {
  const a = createSave();
  assert.deepEqual(a.story, { stage: 0, clears: { major: 0, challenge: 0 } });
  a.story.clears.major = 9;
  assert.equal(createSave().story.clears.major, 0);
});

test('SAVE1 validateSave: story 형식(키·정수·미지 키)', () => {
  assert.equal(invalid((s) => { delete s.story; }).ok, false);
  assert.equal(invalid((s) => { s.story = null; }).ok, false);
  assert.equal(invalid((s) => { s.story = story(3, 2, 1); }).ok, true);
  assert.equal(invalid((s) => { s.story.clears.major = -1; }).ok, false);
  assert.equal(invalid((s) => { s.story.clears.challenge = 1.5; }).ok, false);
  assert.equal(invalid((s) => { s.story.stage = '1'; }).ok, false);
  assert.equal(invalid((s) => { s.story.clears.extra = 1; }).ok, false);
  assert.equal(invalid((s) => { s.story.cheat = 1; }).ok, false);
  assert.equal(invalid((s) => { delete s.story.clears; }).ok, false);
  assert.equal(invalid((s) => { s.story.lastWinKey = 'abc'; }).ok, true);
  assert.equal(invalid((s) => { s.story.lastWinKey = 7; }).ok, false);
  assert.ok(errorAt(invalid((s) => { s.story.clears.major = -1; }), 'story.clears.major', 'BAD_VALUE'));
});

test('SAVE1 migrate v1→v2: 기존 stats.wins 는 전부 스토리 승리(major), challenge 0', () => {
  for (const w of [0, 1, 5]) {
    const m = migrateSave(v1Save(w));
    assert.equal(m.version, 2);
    assert.deepEqual(m.story, story(w, 0, 0), `wins ${w}`);
    assert.equal(m.stats.wins, w);
    assert.equal(validateSave(m).ok, true, JSON.stringify(validateSave(m).errors));
  }
});

test('SAVE1 migrate v1→v2: 빈·손상 세이브(wins 없음·음수·소수·문자열)는 0 으로', () => {
  assert.deepEqual(migrateSave({ version: 1 }).story, story(0));
  assert.deepEqual(migrateSave({}).story, story(0));
  for (const bad of [-3, 1.5, '4', null, NaN]) {
    const s = v1Save(0);
    s.stats.wins = bad;
    assert.deepEqual(migrateSave(s).story, story(0), String(bad));
  }
  const s2 = v1Save(2);
  s2.stats = null;
  assert.deepEqual(migrateSave(s2).story, story(0));
  assert.doesNotThrow(() => migrateSave({ version: 1, stats: 'x' }));
});

test('SAVE1 migrate: 멱등 — v2 는 story 를 건드리지 않고, v1 변환을 두 번 해도 같다', () => {
  const m = migrateSave(v1Save(4));
  assert.deepEqual(migrateSave(m), m);
  const v2 = createSave();
  v2.story = story(2, 7, 1);
  assert.deepEqual(migrateSave(v2).story, story(2, 7, 1));
  const orig = v1Save(3);
  assert.deepEqual(migrateSave(orig), migrateSave(structuredClone(orig)));
});

test('SAVE1 migrate: v1 입력은 변경하지 않는다', () => {
  const s = v1Save(2);
  assertNotMutated(s, migrateSave);
});

test('SAVE1 repairSave: v1 손상 세이브도 v2 로 살린다(wins 보존)', () => {
  const s = v1Save(3);
  s.settings.bgm = 99;
  const r = repairSave(s, 5);
  assert.equal(r.save.version, 2);
  assert.equal(r.save.story.clears.major, 3);
  assert.equal(validateSave(r.save).ok, true);
  const t = createSave();
  t.story = { stage: 'x', clears: { major: -1, challenge: 0 } };
  const r2 = repairSave(t, 5);
  assert.deepEqual(r2.save.story, story(0));
  assert.equal(validateSave(r2.save).ok, true);
});

test('SAVE1 storyGate: 경계 2/3/4, 도전 승리는 세지 않음, 깨진 입력은 false', () => {
  assert.equal(STORY_GATE_CLEARS, 3);
  const g = (major, challenge = 0) => storyGate({ story: story(major, challenge) });
  assert.equal(g(0), false);
  assert.equal(g(2), false);
  assert.equal(g(3), true);
  assert.equal(g(4), true);
  assert.equal(g(2, 50), false);
  assert.equal(g(3, 0), true);
  for (const bad of [null, undefined, {}, { story: null }, { story: { clears: {} } }, { story: { clears: { major: '3' } } }]) assert.equal(storyGate(bad), false);
});

test('SAVE1 mergeSaves: 두 기기 충돌 — 카운터는 항목별 max, stage max, 한쪽 story 없어도 동작', () => {
  const a = createSave({ now: 100 });
  const b = createSave({ now: 200 });
  a.story = story(3, 0, 1);
  b.story = story(2, 4, 2);
  const m = mergeSaves(a, b);
  assert.deepEqual(m.story, story(3, 4, 2));
  assert.deepEqual(mergeSaves(b, a).story, story(3, 4, 2));
  assert.equal(validateSave(m).ok, true);
  const old = v1Save(5, 300); // story 없는 서버본(옛 저장분) 도 병합 가능
  const m2 = mergeSaves(a, old);
  assert.equal(m2.story.clears.major, 5);
  assert.equal(mergeSaves(old, old).story.clears.major, 5);
  assertNotMutated(a, (x) => mergeSaves(x, b));
});

test('SAVE1 mergeSaves: lastWinKey 는 더 새로운 세이브 것', () => {
  const a = createSave({ now: 100 });
  const b = createSave({ now: 200 });
  a.story.lastWinKey = 'old';
  b.story.lastWinKey = 'new';
  assert.equal(mergeSaves(a, b).story.lastWinKey, 'new');
  delete b.story.lastWinKey;
  assert.equal('lastWinKey' in mergeSaves(a, b).story, false);
});

test('SAVE1 checkMonotonic: 카운터·stage 감소 금지, 증가·동일은 통과', () => {
  const prev = createSave();
  prev.story = story(2, 1, 1);
  const next = (m, c, st) => { const n = clonePlain(prev); n.story = story(m, c, st); return n; };
  assert.equal(checkMonotonic(prev, next(2, 1, 1)).ok, true);
  assert.equal(checkMonotonic(prev, next(3, 2, 2)).ok, true);
  for (const [m, c, st, path] of [[1, 1, 1, 'story.clears.major'], [2, 0, 1, 'story.clears.challenge'], [2, 1, 0, 'story.stage']]) {
    const r = checkMonotonic(prev, next(m, c, st));
    assert.equal(r.ok, false, path);
    assert.ok(r.errors.some((e) => e.code === 'STORY_DECREASED' && e.path === path), JSON.stringify(r.errors));
  }
  const noStory = clonePlain(prev);
  delete noStory.story;
  assert.equal(checkMonotonic(noStory, prev).ok, true); // 옛 저장분 → 새
});

function clonePlain(v) { return JSON.parse(JSON.stringify(v)); }

test('SAVE1 carryStory: 구 클라(v1) 업로드는 서버 저장분의 story 를 못 줄인다', () => {
  const stored = createSave({ now: 100 });
  stored.story = story(4, 3, 2);
  const incoming = migrateSave(v1Save(2, 200)); // 구 클라: wins 2 만 안다
  assert.equal(checkMonotonic(stored, incoming).ok, false);
  const carried = carryStory(stored, incoming);
  assert.deepEqual(carried.story, story(4, 3, 2));
  assert.equal(checkMonotonic(stored, carried).ok, true);
  assert.deepEqual(incoming.story, story(2, 0, 0), '입력 불변');
  assert.equal(carryStory(null, incoming).story.clears.major, 2);
});
