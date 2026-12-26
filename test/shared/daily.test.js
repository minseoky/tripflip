// daily.js — 계약 §14, GDD §8.4, 계약 §20 #40.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  dateKey, dailySeed, dailySetup, dailyStatus, canStartDaily, recordDaily, dailyHistory,
} from '../../src/shared/daily.js';
import {
  fixtureContent, loadRealContent, hasRealContent, loadFixtureJson, mulberryNext, assertNotMutated, assertJsonRoundTrip,
} from '../helpers/index.js';

const V = loadFixtureJson('rng_vectors');

// 계약 §16 세이브 모양(save.js 에 의존하지 않도록 테스트 안에서 만든다)
function baseSave(patch = {}) {
  return {
    version: 1, updatedAt: 0,
    profile: { nick: '', avatar: 'AV_default', createdAt: 0, ageConfirmed: false, title: null },
    unlocks: { species: ['SP_glim', 'SP_moog', 'SP_carapace', 'SP_zizi'], coins: [], relics: [], avatars: ['AV_default'], titles: [], doseMax: 0, daily: true },
    codex: { coins: [], relics: [], items: [], enemies: [], species: [] },
    achievements: {}, records: {},
    stats: { runs: 1, wins: 0, tosses: 0, heads: 0, tails: 0, edges: 0, busts: 0, calls: 0, callHits: 0, maxStreak: 0, maxTrip: 0, kills: 0, gold: 0, playSec: 0 },
    daily: {}, run: null,
    settings: { bgm: 0.6, sfx: 0.8, fastAnim: false, animSpeed: 1, reduceFx: false, fullscreen: false, scale: 'auto', colorAssist: false, showProb: true },
    ...patch,
  };
}

// 손 계산: r = createRng(seed) → speciesId = cand[floor(v1×len)], dose = floor(v2×4)
function expectedSetup(seed, candidates) {
  const a = mulberryNext(seed);
  const b = mulberryNext(a.state);
  return { speciesId: candidates[Math.floor(a.value * candidates.length)], dose: Math.floor(b.value * 4) };
}

const INITIAL_SPECIES = ['SP_glim', 'SP_moog', 'SP_carapace', 'SP_zizi'];

test('계약 §14 dateKey: UTC 기준 YYYY-MM-DD', () => {
  assert.equal(dateKey(0), '1970-01-01');
  assert.equal(dateKey(Date.UTC(2026, 11, 26, 23, 59, 59, 999)), '2026-12-26');
  assert.equal(dateKey(Date.UTC(2026, 11, 27, 0, 0, 0, 0)), '2026-12-27');
  // KST 2026-12-27 08:00 = UTC 2026-12-26 23:00 → UTC 날짜
  assert.equal(dateKey(Date.UTC(2026, 11, 26, 23, 0)), '2026-12-26');
});

test('GDD §8.4 dailySeed: fnv1a32("daily|"+date) 정본 벡터', () => {
  assert.equal(dailySeed('2026-12-26'), V.fnv['daily|2026-12-26']);
});

test('계약 §14 dailySeed: 날짜마다 다르고 uint32', () => {
  const seeds = ['2026-12-25', '2026-12-26', '2026-12-27', '2027-01-01'].map(dailySeed);
  assert.equal(new Set(seeds).size, 4);
  for (const s of seeds) assert.ok(Number.isInteger(s) && s >= 0 && s <= 0xffffffff);
});

test('계약 §14 dailySetup(픽스처): 후보 SP_glim 1종 → int(0,0), 도즈 = int(0,3) (2번째 난수)', async () => {
  const content = await fixtureContent();
  const date = '2026-12-26';
  const seed = dailySeed(date);
  const exp = expectedSetup(seed, ['SP_glim']);
  assert.deepEqual(dailySetup(content, date), { date, seed, speciesId: 'SP_glim', dose: exp.dose });
});

test('계약 §14 dailySetup(실제 콘텐츠): 처음부터 해금된 4종족 중 1, species.json 순 후보 — 손 계산 일치', { skip: !hasRealContent() }, async () => {
  const content = await loadRealContent();
  for (const date of ['2026-12-26', '2026-12-27', '2027-01-01', '2027-02-14', '2027-07-04']) {
    const seed = dailySeed(date);
    const exp = expectedSetup(seed, INITIAL_SPECIES);
    assert.deepEqual(dailySetup(content, date), { date, seed, ...exp }, date);
  }
});

test('계약 §20 #40 dailySetup: 해금 종족(SP_null·SP_echo)은 절대 나오지 않고 도즈 0~3 (40일)', { skip: !hasRealContent() }, async () => {
  const content = await loadRealContent();
  const start = Date.UTC(2027, 0, 1);
  for (let d = 0; d < 40; d++) {
    const s = dailySetup(content, dateKey(start + d * 86400000));
    assert.ok(INITIAL_SPECIES.includes(s.speciesId), s.speciesId);
    assert.ok(Number.isInteger(s.dose) && s.dose >= 0 && s.dose <= 3);
  }
});

test('계약 §14 dailySetup: 후보는 unlock 이 없거나 unlock.ach 가 없는 종족(픽스처에 잠긴 종족 추가)', async () => {
  const content = await fixtureContent((raw) => {
    const locked = structuredClone(raw.species.species[0]);
    locked.id = 'SP_moog';
    locked.unlock = { ach: 'ACH_house_down' };
    // 시작 주머니는 기본 코인만(POUCH_COIN 회피), 시작 유물은 species 가 맞는 새 starter(STARTER_RELIC 회피)
    locked.pouch = [{ id: 'BAS_jab', count: 5 }, { id: 'BAS_shell', count: 5 }];
    raw.relics.relics.push({ id: 'REL_spore_cap', name: '포자 모자', kind: 'starter', species: 'SP_moog', text: '-', art: 'relic_lucky_antenna' });
    locked.relic = 'REL_spore_cap';
    raw.species.species.push(locked);
  });
  for (const date of ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']) {
    assert.equal(dailySetup(content, date).speciesId, 'SP_glim', date);
  }
});

test('계약 §0.4 dailySetup: 결정론·JSON 직렬화 가능', async () => {
  const content = await fixtureContent();
  const a = dailySetup(content, '2026-12-31');
  assert.deepEqual(dailySetup(content, '2026-12-31'), a);
  assertJsonRoundTrip(a);
});

test('계약 §14 dailyStatus: 기록 없음 → attempted false', () => {
  const st = dailyStatus(baseSave(), '2026-12-26');
  assert.equal(st.attempted, false);
  assert.equal(st.record ?? null, null);
});

test('계약 §14 dailyStatus: daily[date] 존재 → attempted true, record 그 값', () => {
  const rec = { score: 1800, outcome: 'defeat', floor: 21 };
  const st = dailyStatus(baseSave({ daily: { '2026-12-26': rec } }), '2026-12-26');
  assert.equal(st.attempted, true);
  assert.deepEqual(st.record, rec);
  assert.equal(dailyStatus(baseSave({ daily: { '2026-12-26': rec } }), '2026-12-27').attempted, false);
});

test('계약 §14 dailyStatus: 진행 중 런이 오늘 일일 런이면 attempted true', () => {
  const save = baseSave({ run: { v: 1, seed: String(dailySeed('2026-12-26')), speciesId: 'SP_glim', daily: '2026-12-26' } });
  assert.equal(dailyStatus(save, '2026-12-26').attempted, true);
  assert.equal(dailyStatus(save, '2026-12-27').attempted, false);
});

test('계약 §14 canStartDaily: 가능 → { ok:true, reason:null }', () => {
  assert.deepEqual(canStartDaily(baseSave(), '2026-12-26'), { ok: true, reason: null });
});

test('계약 §14 canStartDaily: unlocks.daily false → locked', () => {
  const save = baseSave();
  save.unlocks.daily = false;
  assert.deepEqual(canStartDaily(save, '2026-12-26'), { ok: false, reason: 'locked' });
});

test('계약 §14 canStartDaily: 이미 시도 → attempted', () => {
  const save = baseSave({ daily: { '2026-12-26': { score: 1, outcome: 'defeat', floor: 1 } } });
  assert.deepEqual(canStartDaily(save, '2026-12-26'), { ok: false, reason: 'attempted' });
});

test('계약 §14 canStartDaily: 다른 런 진행 중 → runActive', () => {
  const save = baseSave({ run: { v: 1, seed: '5', speciesId: 'SP_glim', daily: null } });
  assert.deepEqual(canStartDaily(save, '2026-12-26'), { ok: false, reason: 'runActive' });
});

test('계약 §14 canStartDaily: 사유가 겹치면 표 순서(locked > attempted > runActive)', () => {
  const save = baseSave({
    daily: { '2026-12-26': { score: 1, outcome: 'defeat', floor: 1 } },
    run: { v: 1, seed: '5', speciesId: 'SP_glim', daily: null },
  });
  assert.equal(canStartDaily(save, '2026-12-26').reason, 'attempted');
  save.unlocks.daily = false;
  assert.equal(canStartDaily(save, '2026-12-26').reason, 'locked');
});

test('계약 §14 recordDaily: daily[date] = {score, outcome, floor}, 입력 불변', () => {
  const save = baseSave();
  const next = assertNotMutated(save, (s) => recordDaily(s, '2026-12-26', { score: 900, outcome: 'victory', floor: 34 }));
  assert.deepEqual(next.daily, { '2026-12-26': { score: 900, outcome: 'victory', floor: 34 } });
  assertJsonRoundTrip(next);
});

test('GDD §8.4 recordDaily: 하루 1회 — 이미 있으면 같은 참조', () => {
  const save = baseSave({ daily: { '2026-12-26': { score: 10, outcome: 'defeat', floor: 3 } } });
  assert.equal(recordDaily(save, '2026-12-26', { score: 9999, outcome: 'victory', floor: 34 }), save);
});

test('계약 §14 dailyHistory: 날짜 내림차순 [{date, score, outcome, floor}]', () => {
  const save = baseSave({
    daily: {
      '2026-12-24': { score: 5, outcome: 'defeat', floor: 4 },
      '2027-01-02': { score: 7, outcome: 'victory', floor: 34 },
      '2026-12-30': { score: 6, outcome: 'defeat', floor: 12 },
    },
  });
  assert.deepEqual(dailyHistory(save), [
    { date: '2027-01-02', score: 7, outcome: 'victory', floor: 34 },
    { date: '2026-12-30', score: 6, outcome: 'defeat', floor: 12 },
    { date: '2026-12-24', score: 5, outcome: 'defeat', floor: 4 },
  ]);
  assert.deepEqual(dailyHistory(baseSave()), []);
});
