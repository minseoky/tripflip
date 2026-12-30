// unlocks.js — 계약 §13.2, GDD §8.2·§8.3, 계약 §20 #41·#42·#44·#64.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeUnlocks, isSpeciesUnlocked, runUnlocks, applyRunEnd, codexSeen,
} from '../../src/shared/unlocks.js';
import * as C from '../../src/shared/constants.js';
import {
  fixtureContent, loadRealContent, hasRealContent, assertNotMutated, assertJsonRoundTrip,
} from '../helpers/index.js';

const REAL = { skip: !hasRealContent() };
const ZERO_STATS = Object.fromEntries(C.SAVE_STAT_KEYS.map((k) => [k, 0]));
const INITIAL_SPECIES = ['SP_glim', 'SP_moog', 'SP_carapace', 'SP_zizi'];
const NOW = 1766800000000;

function makeSave(patch = {}) {
  return {
    version: 2, updatedAt: 0, story: { stage: 0, clears: { major: 0, challenge: 0 } },
    profile: { nick: 'n', avatar: 'AV_default', createdAt: 1, ageConfirmed: true, title: null },
    unlocks: { species: [...INITIAL_SPECIES], coins: [], relics: [], avatars: ['AV_default'], titles: [], doseMax: 0, daily: false },
    codex: { coins: [], relics: [], items: [], enemies: [], species: [] },
    achievements: {}, records: {}, stats: { ...ZERO_STATS }, daily: {}, run: null,
    settings: { bgm: 0.6, sfx: 0.8, fastAnim: false, animSpeed: 1, reduceFx: false, fullscreen: false, scale: 'auto', colorAssist: false, showProb: true },
    ...patch,
  };
}

function runStats(over = {}) {
  const s = Object.fromEntries(C.RUN_STATS.map((k) => [k, 0]));
  s.doseWin = -1;
  return { ...s, ...over };
}

// 승리 런 요약(계약 §11.8): dose 2, score 2521
function victorySummary(over = {}) {
  const stats = runStats({
    floors: 33, kills: 40, elites: 7, bosses: 4, actsCleared: 4, tosses: 100, heads: 50, tails: 45, edges: 5, busts: 2,
    maxStreak: 5, maxTrip: 9, calls: 10, callHits: 6, maxCallStreak: 2, maxLuck: 30, minLuck: -10, maxCashoutTrip: 6,
    merges: 1, pouchSize: 18, timeSec: 1800, dose: 2, victory: 1, doseWin: 2,
  });
  return {
    outcome: 'victory', victory: true, speciesId: 'SP_glim', dose: 2, daily: null, act: 4, floors: 33, hp: 40, maxHp: 70, gold: 133,
    timeSec: 1800, pouchSize: 18, relics: ['REL_lucky_antenna', 'REL_insurance'], stats,
    score: { total: 2521, base: 2101, mult: 12, parts: {} }, ...over,
  };
}

// 1막에서 패배한 런 요약
function defeatSummary(over = {}) {
  const stats = runStats({ floors: 6, kills: 5, tosses: 20, heads: 9, tails: 11, busts: 1, maxStreak: 2, maxTrip: 5, pouchSize: 11, timeSec: 400, dose: 0 });
  return {
    outcome: 'defeat', victory: false, speciesId: 'SP_moog', dose: 0, daily: null, act: 1, floors: 6, hp: 0, maxHp: 75, gold: 40,
    timeSec: 400, pouchSize: 11, relics: ['REL_spore_cap'], stats, score: { total: 105, base: 105, mult: 10, parts: {} }, ...over,
  };
}

const byTypeId = (a, b) => (a.type + a.id < b.type + b.id ? -1 : 1);

// ---- computeUnlocks ----

test('계약 §13.2 computeUnlocks(실제): 새 세이브 → 처음부터 해금된 4종족, 나머지 기본값', REAL, async () => {
  const content = await loadRealContent();
  assert.deepEqual(computeUnlocks(content, makeSave()), {
    species: INITIAL_SPECIES, coins: [], relics: [], avatars: ['AV_default'], titles: [], doseMax: 0, daily: false,
  });
});

test('계약 §13.2 computeUnlocks: 처음부터 해금 종족은 save.unlocks.species 가 비어도 포함', REAL, async () => {
  const content = await loadRealContent();
  const save = makeSave();
  save.unlocks.species = [];
  assert.deepEqual(computeUnlocks(content, save).species, INITIAL_SPECIES);
});

test('GDD §8.2 computeUnlocks: ACH_act3 → SP_null (species.json 순서 유지)', REAL, async () => {
  const content = await loadRealContent();
  const u = computeUnlocks(content, makeSave({ achievements: { ACH_act3: 1 } }));
  assert.deepEqual(u.species, ['SP_glim', 'SP_moog', 'SP_carapace', 'SP_zizi', 'SP_null']);
});

test('GDD §8.2·§20 #41 computeUnlocks: ACH_house_down → SP_echo + 보스 유물 3(relics.json 순)', REAL, async () => {
  const content = await loadRealContent();
  const u = computeUnlocks(content, makeSave({ achievements: { ACH_house_down: 1 } }));
  assert.deepEqual(u.species, ['SP_glim', 'SP_moog', 'SP_carapace', 'SP_zizi', 'SP_echo']);
  assert.deepEqual(u.relics, ['REL_echo_chamber', 'REL_blood_chips', 'REL_time_loop']);
});

test('GDD §8.2 computeUnlocks: 해금 코인(ACH_edge_10 → RAR_golden_edge, ACH_no_bust_run → RAR_house_key) coins.json 순', REAL, async () => {
  const content = await loadRealContent();
  const u = computeUnlocks(content, makeSave({ achievements: { ACH_no_bust_run: 5, ACH_edge_10: 9 } }));
  assert.deepEqual(u.coins, ['RAR_golden_edge', 'RAR_house_key']);
});

test('계약 §20 #42 computeUnlocks: reward coin(ACH_first_bust → COM_cool_breeze)·relic(ACH_streak_8 → REL_pattern_book) 포함', REAL, async () => {
  const content = await loadRealContent();
  const u = computeUnlocks(content, makeSave({ achievements: { ACH_first_bust: 1, ACH_streak_8: 2 } }));
  assert.deepEqual(u.coins, ['COM_cool_breeze']);
  assert.deepEqual(u.relics, ['REL_pattern_book']);
});

test('계약 §13.2 computeUnlocks: avatar·title 보상은 기존 순서 뒤에 추가', REAL, async () => {
  const content = await loadRealContent();
  const save = makeSave({ achievements: { ACH_codex_coins: 3, ACH_all_species: 1, ACH_dose_10: 2 } });
  save.unlocks.titles = ['TITLE_old'];
  const u = computeUnlocks(content, save);
  assert.equal(u.avatars[0], 'AV_default');
  assert.deepEqual([...u.avatars].sort(), ['AV_default', 'AV_golden_coin', 'AV_rainbow']);
  assert.deepEqual(u.titles, ['TITLE_old', 'TITLE_house_nightmare']);
});

test('계약 §13.2 computeUnlocks: 기존 save.unlocks 항목은 유지(합집합), doseMax·daily 는 save 값 그대로', REAL, async () => {
  const content = await loadRealContent();
  const save = makeSave();
  save.unlocks.coins = ['RAR_overdose'];
  save.unlocks.doseMax = 7;
  save.unlocks.daily = true;
  const u = computeUnlocks(content, save);
  assert.deepEqual(u.coins, ['RAR_overdose']);
  assert.equal(u.doseMax, 7);
  assert.equal(u.daily, true);
});

test('계약 §13.2 computeUnlocks(픽스처): ACH_edge_10 → RAR_golden_edge, ACH_house_down → AV_house, 입력 불변', async () => {
  const content = await fixtureContent();
  const save = makeSave({ achievements: { ACH_edge_10: 1, ACH_house_down: 2 } });
  save.unlocks.species = [];
  const u = assertNotMutated(save, (s) => computeUnlocks(content, s));
  assert.deepEqual(u.species, ['SP_glim']);
  assert.deepEqual(u.coins, ['RAR_golden_edge']);
  assert.deepEqual(u.avatars, ['AV_default', 'AV_house']);
  assertJsonRoundTrip(u);
});

// ---- isSpeciesUnlocked / runUnlocks ----

test('계약 §13.2 isSpeciesUnlocked: 기본 종족 true, 잠긴 종족은 업적·기존 해금으로만 true', REAL, async () => {
  const content = await loadRealContent();
  assert.equal(isSpeciesUnlocked(content, makeSave(), 'SP_glim'), true);
  assert.equal(isSpeciesUnlocked(content, makeSave(), 'SP_null'), false);
  assert.equal(isSpeciesUnlocked(content, makeSave(), 'SP_echo'), false);
  assert.equal(isSpeciesUnlocked(content, makeSave({ achievements: { ACH_act3: 1 } }), 'SP_null'), true);
  const s = makeSave();
  s.unlocks.species.push('SP_echo');
  assert.equal(isSpeciesUnlocked(content, s, 'SP_echo'), true);
});

test('계약 §13.2 runUnlocks: computeUnlocks 의 { coins, relics } 와 같다', REAL, async () => {
  const content = await loadRealContent();
  const save = makeSave({ achievements: { ACH_house_down: 1, ACH_edge_10: 1 } });
  const full = computeUnlocks(content, save);
  assert.deepEqual(runUnlocks(content, save), { coins: full.coins, relics: full.relics });
});

// ---- applyRunEnd ----

test('계약 §13.2 applyRunEnd ① records: 승리 → runs·wins +1, bestScore·bestFloor·bestTimeSec', REAL, async () => {
  const content = await loadRealContent();
  const { save } = applyRunEnd(content, makeSave(), victorySummary(), { now: NOW });
  assert.deepEqual(save.records.SP_glim['2'], { runs: 1, wins: 1, bestScore: 2521, bestTimeSec: 1800, bestFloor: 33 });
});

test('HW-14 applyRunEnd: 포기한 런은 runs 만 올리고 bestScore·bestFloor 에 들어가지 않는다', REAL, async () => {
  const content = await loadRealContent();
  const { save } = applyRunEnd(content, makeSave(), victorySummary({ victory: false, outcome: 'defeat', abandoned: true }), { now: NOW });
  assert.equal(save.records.SP_glim['2'].runs, 1);
  assert.equal(save.records.SP_glim['2'].bestScore, 0);
  assert.equal(save.records.SP_glim['2'].bestFloor, 0);
});

test('계약 §13.2 applyRunEnd ①: 기존 기록과 max/min 결합(bestTimeSec 더 짧은 쪽)', REAL, async () => {
  const content = await loadRealContent();
  const prev = makeSave({ records: { SP_glim: { 2: { runs: 4, wins: 2, bestScore: 3000, bestTimeSec: 1500, bestFloor: 34 } } } });
  const { save } = applyRunEnd(content, prev, victorySummary(), { now: NOW });
  assert.deepEqual(save.records.SP_glim['2'], { runs: 5, wins: 3, bestScore: 3000, bestTimeSec: 1500, bestFloor: 34 });
});

test('계약 §13.2 applyRunEnd ①: 패배 → wins 그대로, bestTimeSec null 유지', REAL, async () => {
  const content = await loadRealContent();
  const { save } = applyRunEnd(content, makeSave(), defeatSummary(), { now: NOW });
  assert.deepEqual(save.records.SP_moog['0'], { runs: 1, wins: 0, bestScore: 105, bestTimeSec: null, bestFloor: 6 });
});

test('계약 §13.2 applyRunEnd ② stats: 카운트 합, gold·playSec 누적, maxStreak·maxTrip 최댓값', REAL, async () => {
  const content = await loadRealContent();
  const prev = makeSave({ stats: { ...ZERO_STATS, runs: 2, tosses: 30, maxStreak: 7, maxTrip: 3, gold: 10, playSec: 60 } });
  const { save } = applyRunEnd(content, prev, victorySummary(), { now: NOW });
  assert.deepEqual(save.stats, {
    runs: 3, wins: 1, tosses: 130, heads: 50, tails: 45, edges: 5, busts: 2, calls: 10, callHits: 6,
    maxStreak: 7, maxTrip: 9, kills: 40, gold: 143, playSec: 1860,
  });
});

test('계약 §13.2 applyRunEnd ④⑤: unlocks.daily = true, 승리면 doseMax = max(doseMax, min(10, dose+1))', REAL, async () => {
  const content = await loadRealContent();
  const r1 = applyRunEnd(content, makeSave(), victorySummary(), { now: NOW });
  assert.equal(r1.save.unlocks.daily, true);
  assert.equal(r1.save.unlocks.doseMax, 3);
  const prev = makeSave();
  prev.unlocks.doseMax = 6;
  assert.equal(applyRunEnd(content, prev, victorySummary(), { now: NOW }).save.unlocks.doseMax, 6);
  const top = victorySummary({ dose: 10 });
  top.stats.dose = 10;
  top.stats.doseWin = 10;
  prev.unlocks.doseMax = 10;
  assert.equal(applyRunEnd(content, prev, top, { now: NOW }).save.unlocks.doseMax, 10);
});

test('계약 §13.2 applyRunEnd ⑤: 패배는 doseMax 를 올리지 않지만 daily 해금은 된다', REAL, async () => {
  const content = await loadRealContent();
  const { save } = applyRunEnd(content, makeSave(), defeatSummary(), { now: NOW });
  assert.equal(save.unlocks.doseMax, 0);
  assert.equal(save.unlocks.daily, true);
});

test('계약 §13.2 applyRunEnd ⑥⑦·§20 #64: 업적(계정 업적은 누적 후 평가) → achievements[id]=now, unlocked 목록', REAL, async () => {
  const content = await loadRealContent();
  const res = applyRunEnd(content, makeSave(), victorySummary(), { now: NOW });
  assert.deepEqual(res.achievements, [
    'ACH_first_flip', 'ACH_first_bust', 'ACH_act1', 'ACH_act2', 'ACH_act3', 'ACH_house_down', 'ACH_edge_1', 'ACH_streak_5',
  ]);
  for (const id of res.achievements) assert.equal(res.save.achievements[id], NOW, id);
  assert.equal(Object.keys(res.save.achievements).length, 8);
  assert.deepEqual([...res.unlocked].sort(byTypeId), [
    { type: 'coin', id: 'COM_cool_breeze' },
    { type: 'relic', id: 'REL_blood_chips' },
    { type: 'relic', id: 'REL_echo_chamber' },
    { type: 'relic', id: 'REL_time_loop' },
    { type: 'species', id: 'SP_echo' },
    { type: 'species', id: 'SP_null' },
  ]);
  assert.deepEqual(res.save.unlocks.species, ['SP_glim', 'SP_moog', 'SP_carapace', 'SP_zizi', 'SP_null', 'SP_echo']);
  assert.deepEqual(res.save.unlocks.relics, ['REL_echo_chamber', 'REL_blood_chips', 'REL_time_loop']);
});

test('계약 §13.2 applyRunEnd ⑥: 이미 가진 업적은 타임스탬프 유지, 반환 목록에도 없음', REAL, async () => {
  const content = await loadRealContent();
  const prev = makeSave({ achievements: { ACH_first_flip: 5, ACH_house_down: 6 } });
  prev.unlocks.species.push('SP_echo');
  const res = applyRunEnd(content, prev, victorySummary(), { now: NOW });
  assert.equal(res.save.achievements.ACH_first_flip, 5);
  assert.equal(res.save.achievements.ACH_house_down, 6);
  assert.ok(!res.achievements.includes('ACH_first_flip'));
  assert.ok(!res.unlocked.some((u) => u.type === 'species' && u.id === 'SP_echo'), '이미 해금된 항목은 unlocked 에 없다');
});

test('계약 §13.2 applyRunEnd ③: 일일 런이면 recordDaily(score·outcome·floor)', REAL, async () => {
  const content = await loadRealContent();
  const { save } = applyRunEnd(content, makeSave(), defeatSummary({ daily: '2026-12-26' }), { now: NOW });
  assert.deepEqual(save.daily, { '2026-12-26': { score: 105, outcome: 'defeat', floor: 6 } });
  const plain = applyRunEnd(content, makeSave(), defeatSummary(), { now: NOW }).save;
  assert.deepEqual(plain.daily, {});
});

test('계약 §13.2 applyRunEnd ⑧⑨: codex 에 relics·speciesId, run = null, updatedAt = now', REAL, async () => {
  const content = await loadRealContent();
  const prev = makeSave({ run: { v: 1, seed: '1', speciesId: 'SP_glim' } });
  prev.codex.relics = ['REL_mojo_jar'];
  const { save } = applyRunEnd(content, prev, victorySummary(), { now: NOW });
  assert.deepEqual(save.codex.relics, ['REL_mojo_jar', 'REL_lucky_antenna', 'REL_insurance']);
  assert.ok(save.codex.species.includes('SP_glim'));
  assert.equal(save.run, null);
  assert.equal(save.updatedAt, NOW);
});

test('계약 §0.5 applyRunEnd: 입력 세이브·요약 불변, 결과 JSON 왕복', REAL, async () => {
  const content = await loadRealContent();
  const prev = makeSave();
  const summary = victorySummary();
  const res = assertNotMutated(prev, () => assertNotMutated(summary, () => applyRunEnd(content, prev, summary, { now: NOW })));
  assertJsonRoundTrip(res);
});

test('계약 §13.2 applyRunEnd(픽스처): 런 업적 ACH_edge_10 → RAR_golden_edge 해금(unlocked 에 coin)', async () => {
  const content = await fixtureContent();
  const prev = makeSave();
  prev.unlocks.species = ['SP_glim'];
  const summary = victorySummary({ speciesId: 'SP_glim', relics: ['REL_lucky_antenna'] });
  summary.stats.edges = 10;
  const res = applyRunEnd(content, prev, summary, { now: NOW });
  assert.ok(res.achievements.includes('ACH_edge_10'));
  assert.ok(res.unlocked.some((u) => u.type === 'coin' && u.id === 'RAR_golden_edge'));
  assert.ok(res.save.unlocks.coins.includes('RAR_golden_edge'));
});

// ---- codexSeen ----

test('계약 §13.2 codexSeen: 합집합(save.addCodex 와 같음), 입력 불변', () => {
  const save = makeSave();
  save.codex.enemies = ['EN_slime_slot'];
  const n = assertNotMutated(save, (s) => codexSeen(s, { enemies: ['EN_drip_bat', 'EN_slime_slot'], items: ['ITM_trip_candy'] }));
  assert.deepEqual(n.codex.enemies, ['EN_slime_slot', 'EN_drip_bat']);
  assert.deepEqual(n.codex.items, ['ITM_trip_candy']);
  assert.deepEqual(n.codex.coins, []);
});


const STORY = { dose: 0, mode: 'story' };
// ---- SAVE1: 스토리 승리 카운터 ----

test('SAVE1 applyRunEnd: 스토리 모드 승리는 story.clears.major +1, challenge 는 그대로', REAL, async () => {
  const content = await loadRealContent();
  const { save } = applyRunEnd(content, makeSave(), victorySummary(STORY), { now: NOW });
  assert.deepEqual(save.story.clears, { major: 1, challenge: 0 });
  const again = applyRunEnd(content, save, victorySummary({ ...STORY, timeSec: 1700 }), { now: NOW });
  assert.deepEqual(again.save.story.clears, { major: 2, challenge: 0 });
});

test('SAVE1 applyRunEnd: 패배·포기는 카운터를 올리지 않는다', REAL, async () => {
  const content = await loadRealContent();
  assert.equal(applyRunEnd(content, makeSave(), defeatSummary(), { now: NOW }).save.story.clears.major, 0);
  assert.equal(applyRunEnd(content, makeSave(), victorySummary({ ...STORY, abandoned: true, victory: false, outcome: 'defeat' }), { now: NOW }).save.story.clears.major, 0);
});

test('SAVE1 applyRunEnd: 같은 런 요약을 다시 정산해도(새로고침·재전송) 한 번만 올라간다', REAL, async () => {
  const content = await loadRealContent();
  const sum = victorySummary(STORY);
  const first = applyRunEnd(content, makeSave(), sum, { now: NOW, runSeed: '12345' });
  const second = applyRunEnd(content, first.save, sum, { now: NOW + 5, runSeed: '12345' });
  assert.equal(first.save.story.clears.major, 1);
  assert.equal(second.save.story.clears.major, 1);
  const other = applyRunEnd(content, second.save, sum, { now: NOW + 9, runSeed: '99999' });
  assert.equal(other.save.story.clears.major, 2);
});

test('SAVE1 applyRunEnd: story 없는 옛 모양 세이브도 던지지 않고 이어 센다', REAL, async () => {
  const content = await loadRealContent();
  const old = makeSave();
  delete old.story;
  old.stats.wins = 4;
  const { save } = applyRunEnd(content, old, victorySummary(STORY), { now: NOW });
  assert.equal(save.story.clears.major, 5);
});
