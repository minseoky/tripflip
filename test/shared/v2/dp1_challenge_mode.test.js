// DP1: 스토리/도전 분리 2단계 — run.mode · 모드별 승리 카운터 · 게이트 · 기록 분리 · 구 런 호환.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as V from '../../../src/shared/v2/index.js';
import { contentV2 } from '../../helpers/c1_v2.js';
import { applyRunEnd } from '../../../src/shared/unlocks.js';
import { storyGate, createSave } from '../../../src/shared/save.js';
import { loadRealContent } from '../../helpers/index.js';
import { speciesRates, modeOfDose } from '../../../src/client/meta/model.js';
import { recordTotals } from '../../../src/client/scenes/hub.js';
import { challengeOpen, modeChoices } from '../../../src/client/scenes/speciesselect.js';

const C = contentV2();
const mk = (o = {}) => V.createRun(C, { seed: 11, speciesId: 'SP_glim', ...o }).run;

test('DP1 createRun: mode 기본값 — 도즈 0 = story, 1~10 = challenge, 일일 = challenge', () => {
  assert.equal(mk().mode, 'story');
  assert.equal(mk({ dose: 3 }).mode, 'challenge');
  assert.equal(mk({ dose: 0, daily: '2026-12-31' }).mode, 'challenge');
  assert.equal(mk({ dose: 2, mode: 'challenge' }).dose, 2);
});

test('DP1 createRun: 스토리는 Depth 없음, 도전은 Depth 1~10(모순 입력은 BAD_ARG)', () => {
  assert.throws(() => mk({ dose: 2, mode: 'story' }), { code: 'BAD_ARG' });
  assert.throws(() => mk({ dose: 0, mode: 'challenge' }), { code: 'BAD_ARG' });
  assert.throws(() => mk({ mode: 'weird' }), { code: 'BAD_ARG' });
});

test('DP1 summarizeRun: 결과 요약에 mode 가 실린다', () => {
  assert.equal(V.summarizeRun(C, mk()).mode, 'story');
  assert.equal(V.summarizeRun(C, mk({ dose: 4 })).mode, 'challenge');
});

test('DP1 스냅샷: mode 가 직렬화·복원되고, 구 스냅샷(mode 없음)은 도즈로 추정해 이어진다', () => {
  const r1 = mk({ dose: 5 });
  assert.equal(V.restoreRun(C, V.serializeRun(r1)).mode, 'challenge');
  for (const dose of [0, 5]) {
    const old = JSON.parse(V.serializeRun(mk({ dose })));
    delete old.mode;
    const back = V.restoreRun(C, old);
    assert.equal(back.mode, dose ? 'challenge' : 'story');
    assert.equal(back.screen, 'map'); // 진행 중 런 그대로
  }
  const bad = JSON.parse(V.serializeRun(mk()));
  bad.mode = 'weird';
  assert.throws(() => V.restoreRun(C, bad), { code: 'BAD_STATE' });
  const mismatch = JSON.parse(V.serializeRun(mk()));
  mismatch.mode = 'challenge';
  assert.throws(() => V.restoreRun(C, mismatch), { code: 'BAD_STATE' }); // 도즈 0 인 도전 런은 없다
});

const STAT_KEYS = ['tosses', 'heads', 'tails', 'edges', 'busts', 'calls', 'callHits', 'kills', 'maxStreak', 'maxTrip'];
const win = (over = {}) => ({
  outcome: 'victory', victory: true, abandoned: false, speciesId: 'SP_glim', dose: 0, mode: 'story', daily: null, act: 4, floors: 33, hp: 40, maxHp: 70, gold: 10,
  timeSec: 1000, relics: [], stats: Object.fromEntries(STAT_KEYS.map((k) => [k, 0])),
  score: { total: 1000, base: 1000, mult: 10, parts: {} }, ...over,
});
let n = 0;
const settle = async (save, over) => applyRunEnd(await loadRealContent(), save, win({ timeSec: 1000 + n++, ...over }), { now: 5, runSeed: String(++n) }).save;

test('DP1 승리 카운터: 스토리 승리만 major, 도전 승리는 challenge — 게이트는 3승에서 열린다', async () => {
  let s = createSave({ now: 1 });
  s = await settle(s);
  s = await settle(s);
  assert.deepEqual(s.story.clears, { major: 2, challenge: 0 });
  assert.equal(storyGate(s), false);
  s = await settle(s, { dose: 1, mode: 'challenge' });
  s = await settle(s, { dose: 2, mode: 'challenge' });
  s = await settle(s, { dose: 3, mode: 'challenge' });
  assert.deepEqual(s.story.clears, { major: 2, challenge: 3 });
  assert.equal(storyGate(s), false, '도전 승리는 게이트에 안 들어간다');
  s = await settle(s);
  assert.equal(storyGate(s), true);
  assert.equal(s.story.clears.major, 3);
});

test('DP1 승리 카운터: mode 없는 구 요약은 도즈로 추정, 도전 중복 정산은 한 번만', async () => {
  const content = await loadRealContent();
  const old = win({ dose: 2 });
  delete old.mode;
  const a = applyRunEnd(content, createSave({ now: 1 }), old, { now: 5, runSeed: '9' }).save;
  assert.deepEqual(a.story.clears, { major: 0, challenge: 1 });
  const b = applyRunEnd(content, a, old, { now: 6, runSeed: '9' }).save;
  assert.deepEqual(b.story.clears, { major: 0, challenge: 1 });
});

test('DP1 기록 분리: 도전 기록(depth 1~10)은 스토리 기록(0)과 따로 집계된다', async () => {
  let s = createSave({ now: 1 });
  s = await settle(s, { score: { total: 500, base: 500, mult: 10, parts: {} } });
  s = await settle(s, { dose: 3, mode: 'challenge', score: { total: 9000, base: 9000, mult: 13, parts: {} } });
  const list = C.listSpecies();
  const st = speciesRates(s, list, 'story').find((r) => r.id === 'SP_glim');
  const ch = speciesRates(s, list, 'challenge').find((r) => r.id === 'SP_glim');
  assert.deepEqual([st.runs, st.wins, st.bestScore], [1, 1, 500]);
  assert.deepEqual([ch.runs, ch.wins, ch.bestScore, ch.bestDepth], [1, 1, 9000, 3]);
  assert.deepEqual(recordTotals(s.records, 'story'), { runs: 1, wins: 1, best: 500 });
  assert.deepEqual(recordTotals(s.records, 'challenge'), { runs: 1, wins: 1, best: 9000 });
  assert.equal(modeOfDose(0), 'story');
  assert.equal(modeOfDose(7), 'challenge');
});

test('DP1 게이트 UI: 2승 → 도전 잠김, 3승 → 열림(모드 선택 노출)', () => {
  const s = createSave({ now: 1 });
  s.story.clears.major = 2;
  assert.equal(challengeOpen(s), false);
  assert.deepEqual(modeChoices(s).map((m) => m.id), ['story']);
  s.story.clears.major = 3;
  assert.equal(challengeOpen(s), true);
  assert.deepEqual(modeChoices(s).map((m) => m.id), ['story', 'challenge']);
  s.story.clears.major = 0; s.story.clears.challenge = 9; // 도전 승리는 게이트에 안 셈
  assert.equal(challengeOpen(s), false);
});
