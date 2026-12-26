// achievements.js — 계약 §13.1, GDD §8.3, 계약 §20 #55·#64.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  RUN_STATS, ACCOUNT_STATS, CUSTOM_CONDS, accountStats, checkCond, evaluateAchievements,
} from '../../src/shared/achievements.js';
import * as C from '../../src/shared/constants.js';
import {
  fixtureContent, loadRealContent, hasRealContent, assertNotMutated, assertJsonRoundTrip,
} from '../helpers/index.js';

const ZERO_STATS = Object.fromEntries(C.SAVE_STAT_KEYS.map((k) => [k, 0]));

function makeSave(patch = {}) {
  return {
    version: 1, updatedAt: 0,
    profile: { nick: '', avatar: 'AV_default', createdAt: 0, ageConfirmed: false, title: null },
    unlocks: { species: ['SP_glim', 'SP_moog', 'SP_carapace', 'SP_zizi'], coins: [], relics: [], avatars: ['AV_default'], titles: [], doseMax: 0, daily: false },
    codex: { coins: [], relics: [], items: [], enemies: [], species: [] },
    achievements: {}, records: {}, stats: { ...ZERO_STATS }, daily: {}, run: null,
    settings: { bgm: 0.6, sfx: 0.8, fastAnim: false, animSpeed: 1, reduceFx: false, fullscreen: false, scale: 'auto', colorAssist: false, showProb: true },
    ...patch,
  };
}

// 계약 §11.8 RunSummary 모양. stats 는 RUN_STATS 전부.
function makeSummary(stats = {}, { victory = false } = {}) {
  const base = Object.fromEntries(C.RUN_STATS.map((k) => [k, 0]));
  base.doseWin = -1;
  const st = { ...base, victory: victory ? 1 : 0, ...stats };
  if (victory && !('doseWin' in stats)) st.doseWin = st.dose;
  return {
    outcome: victory ? 'victory' : 'defeat', victory, speciesId: 'SP_glim', dose: st.dose, daily: null, act: 1,
    floors: st.floors, hp: 10, maxHp: 70, gold: 0, timeSec: st.timeSec, pouchSize: st.pouchSize, relics: ['REL_lucky_antenna'],
    stats: st, score: { total: 0, base: 0, mult: 10, parts: {} },
  };
}

const custom = (name) => ({ custom: name });
const acct = (save) => accountStats(save);

// ---- 이름 목록 ----

test('계약 §13.1: RUN_STATS·ACCOUNT_STATS·CUSTOM_CONDS 는 constants 재수출', () => {
  assert.deepEqual([...RUN_STATS], [...C.RUN_STATS]);
  assert.deepEqual([...ACCOUNT_STATS], [...C.ACCOUNT_STATS]);
  assert.deepEqual([...CUSTOM_CONDS], [...C.CUSTOM_CONDS]);
  assert.equal(CUSTOM_CONDS.length, 17);
});

// ---- accountStats ----

test('계약 §13.1 accountStats: save.stats 키 전부 + speciesWins·dailyRuns·codexCoins·codexRelics', () => {
  const save = makeSave({
    stats: { ...ZERO_STATS, runs: 9, wins: 3, tosses: 120, gold: 400 },
    records: {
      SP_glim: { 0: { runs: 3, wins: 1, bestScore: 1, bestTimeSec: 1, bestFloor: 1 }, 1: { runs: 2, wins: 1, bestScore: 1, bestTimeSec: 1, bestFloor: 1 } },
      SP_moog: { 0: { runs: 2, wins: 0, bestScore: 0, bestTimeSec: null, bestFloor: 1 }, 3: { runs: 1, wins: 1, bestScore: 1, bestTimeSec: 1, bestFloor: 1 } },
      SP_zizi: { 0: { runs: 1, wins: 0, bestScore: 0, bestTimeSec: null, bestFloor: 1 } },
    },
    daily: { '2026-12-25': { score: 1, outcome: 'defeat', floor: 1 }, '2026-12-26': { score: 1, outcome: 'defeat', floor: 1 } },
    codex: { coins: ['BAS_jab', 'BAS_shell', 'BAS_penny'], relics: ['REL_x'], items: [], enemies: ['EN_a'], species: [] },
  });
  const a = accountStats(save);
  assert.deepEqual(a, {
    ...ZERO_STATS, runs: 9, wins: 3, tosses: 120, gold: 400,
    speciesWins: 2, // glim(도즈 합산 2승), moog(도즈 3 에서 1승). zizi 0승
    dailyRuns: 2, codexCoins: 3, codexRelics: 1,
  });
  assert.deepEqual(Object.keys(a).sort(), [...C.ACCOUNT_STATS].sort());
});

test('계약 §13.1 accountStats: 빈 세이브 → 전부 0, 입력 불변', () => {
  const save = makeSave();
  const a = assertNotMutated(save, accountStats);
  for (const k of C.ACCOUNT_STATS) assert.equal(a[k], 0, k);
});

// ---- checkCond: stat ----

test('계약 §13.1 checkCond: scope run → summary.stats[stat] 비교(>=)', () => {
  const cond = { stat: 'tosses', op: '>=', value: 1, scope: 'run' };
  const account = acct(makeSave());
  assert.equal(checkCond(cond, { summary: makeSummary({ tosses: 1 }), account }), true);
  assert.equal(checkCond(cond, { summary: makeSummary({ tosses: 0 }), account }), false);
});

test('계약 §13.1 checkCond: op "==" ', () => {
  const cond = { stat: 'edges', op: '==', value: 3, scope: 'run' };
  const account = acct(makeSave());
  assert.equal(checkCond(cond, { summary: makeSummary({ edges: 3 }), account }), true);
  assert.equal(checkCond(cond, { summary: makeSummary({ edges: 4 }), account }), false);
});

test('계약 §13.1 checkCond: scope combat·turn 도 summary.stats 의 최댓값으로 본다', () => {
  const account = acct(makeSave());
  assert.equal(checkCond({ stat: 'maxTrip', op: '>=', value: 12, scope: 'combat' }, { summary: makeSummary({ maxTrip: 12 }), account }), true);
  assert.equal(checkCond({ stat: 'maxTrip', op: '>=', value: 12, scope: 'combat' }, { summary: makeSummary({ maxTrip: 11 }), account }), false);
  assert.equal(checkCond({ stat: 'maxStreak', op: '>=', value: 5, scope: 'turn' }, { summary: makeSummary({ maxStreak: 5 }), account }), true);
});

test('계약 §13.1 checkCond: summary null 이면 run/combat/turn 조건은 false', () => {
  const account = acct(makeSave({ stats: { ...ZERO_STATS, tosses: 999 } }));
  for (const scope of ['run', 'combat', 'turn']) {
    assert.equal(checkCond({ stat: 'tosses', op: '>=', value: 0, scope }, { summary: null, account }), false, scope);
  }
});

test('계약 §13.1 checkCond: scope account → accountStats 값(summary 없어도 됨)', () => {
  const cond = { stat: 'busts', op: '>=', value: 1, scope: 'account' };
  assert.equal(checkCond(cond, { summary: null, account: acct(makeSave({ stats: { ...ZERO_STATS, busts: 1 } })) }), true);
  assert.equal(checkCond(cond, { summary: makeSummary({ busts: 50 }), account: acct(makeSave()) }), false, 'run 값이 아니라 계정 값');
});

test('계약 §13.1 checkCond: account 파생 스탯(speciesWins) 도 stat 으로 쓸 수 있다', () => {
  const save = makeSave({ records: { SP_glim: { 0: { runs: 1, wins: 1, bestScore: 1, bestTimeSec: 1, bestFloor: 1 } } } });
  assert.equal(checkCond({ stat: 'speciesWins', op: '>=', value: 1, scope: 'account' }, { account: acct(save) }), true);
  assert.equal(checkCond({ stat: 'speciesWins', op: '>=', value: 2, scope: 'account' }, { account: acct(save) }), false);
});

// ---- checkCond: custom (계약 §13.1 목록, 경계값) ----

test('계약 §13.1 custom win_no_bust: victory ∧ busts 0', () => {
  const account = acct(makeSave());
  assert.equal(checkCond(custom('win_no_bust'), { summary: makeSummary({ busts: 0 }, { victory: true }), account }), true);
  assert.equal(checkCond(custom('win_no_bust'), { summary: makeSummary({ busts: 1 }, { victory: true }), account }), false);
  assert.equal(checkCond(custom('win_no_bust'), { summary: makeSummary({ busts: 0 }), account }), false, '패배');
});

test('계약 §13.1 custom call_hit_streak_5: maxCallStreak ≥ 5', () => {
  const account = acct(makeSave());
  assert.equal(checkCond(custom('call_hit_streak_5'), { summary: makeSummary({ maxCallStreak: 5 }), account }), true);
  assert.equal(checkCond(custom('call_hit_streak_5'), { summary: makeSummary({ maxCallStreak: 4 }), account }), false);
});

test('계약 §13.1 custom all_tails_cashout_5 / all_heads_cashout_5: allTails5·allHeads5 ≥ 1', () => {
  const account = acct(makeSave());
  assert.equal(checkCond(custom('all_tails_cashout_5'), { summary: makeSummary({ allTails5: 1 }), account }), true);
  assert.equal(checkCond(custom('all_tails_cashout_5'), { summary: makeSummary({ allHeads5: 1 }), account }), false);
  assert.equal(checkCond(custom('all_heads_cashout_5'), { summary: makeSummary({ allHeads5: 2 }), account }), true);
  assert.equal(checkCond(custom('all_heads_cashout_5'), { summary: makeSummary({}), account }), false);
});

test('계약 §13.1 custom luck_reach_60 (maxLuck ≥ 60) / luck_reach_m60 (minLuck ≤ −60)', () => {
  const account = acct(makeSave());
  assert.equal(checkCond(custom('luck_reach_60'), { summary: makeSummary({ maxLuck: 60 }), account }), true);
  assert.equal(checkCond(custom('luck_reach_60'), { summary: makeSummary({ maxLuck: 59 }), account }), false);
  assert.equal(checkCond(custom('luck_reach_m60'), { summary: makeSummary({ minLuck: -60 }), account }), true);
  assert.equal(checkCond(custom('luck_reach_m60'), { summary: makeSummary({ minLuck: -59 }), account }), false);
});

test('계약 §13.1 custom run_merges_3: merges ≥ 3', () => {
  const account = acct(makeSave());
  assert.equal(checkCond(custom('run_merges_3'), { summary: makeSummary({ merges: 3 }), account }), true);
  assert.equal(checkCond(custom('run_merges_3'), { summary: makeSummary({ merges: 2 }), account }), false);
});

test('계약 §13.1 custom win_pouch_le_8 / win_pouch_ge_30: 승리 ∧ 주머니 크기 경계', () => {
  const account = acct(makeSave());
  assert.equal(checkCond(custom('win_pouch_le_8'), { summary: makeSummary({ pouchSize: 8 }, { victory: true }), account }), true);
  assert.equal(checkCond(custom('win_pouch_le_8'), { summary: makeSummary({ pouchSize: 9 }, { victory: true }), account }), false);
  assert.equal(checkCond(custom('win_pouch_le_8'), { summary: makeSummary({ pouchSize: 5 }), account }), false, '패배');
  assert.equal(checkCond(custom('win_pouch_ge_30'), { summary: makeSummary({ pouchSize: 30 }, { victory: true }), account }), true);
  assert.equal(checkCond(custom('win_pouch_ge_30'), { summary: makeSummary({ pouchSize: 29 }, { victory: true }), account }), false);
  assert.equal(checkCond(custom('win_pouch_ge_30'), { summary: makeSummary({ pouchSize: 40 }), account }), false, '패배');
});

test('계약 §13.1 custom boss_kill_turn_1 (oneTurnBoss ≥ 1) / boss_kill_full_hp (fullHpBoss ≥ 1)', () => {
  const account = acct(makeSave());
  assert.equal(checkCond(custom('boss_kill_turn_1'), { summary: makeSummary({ oneTurnBoss: 1 }), account }), true);
  assert.equal(checkCond(custom('boss_kill_turn_1'), { summary: makeSummary({}), account }), false);
  assert.equal(checkCond(custom('boss_kill_full_hp'), { summary: makeSummary({ fullHpBoss: 1 }), account }), true);
  assert.equal(checkCond(custom('boss_kill_full_hp'), { summary: makeSummary({}), account }), false);
});

test('계약 §13.1 custom win_dose_5 / win_dose_10: doseWin ≥ 5 / ≥ 10 (패배 doseWin −1)', () => {
  const account = acct(makeSave());
  assert.equal(checkCond(custom('win_dose_5'), { summary: makeSummary({ dose: 5 }, { victory: true }), account }), true);
  assert.equal(checkCond(custom('win_dose_5'), { summary: makeSummary({ dose: 4 }, { victory: true }), account }), false);
  assert.equal(checkCond(custom('win_dose_5'), { summary: makeSummary({ dose: 7 }), account }), false, '패배 → doseWin −1');
  assert.equal(checkCond(custom('win_dose_10'), { summary: makeSummary({ dose: 10 }, { victory: true }), account }), true);
  assert.equal(checkCond(custom('win_dose_10'), { summary: makeSummary({ dose: 9 }, { victory: true }), account }), false);
});

test('계약 §13.1 custom win_under_20min: victory ∧ timeSec ≤ 1200', () => {
  const account = acct(makeSave());
  assert.equal(checkCond(custom('win_under_20min'), { summary: makeSummary({ timeSec: 1200 }, { victory: true }), account }), true);
  assert.equal(checkCond(custom('win_under_20min'), { summary: makeSummary({ timeSec: 1201 }, { victory: true }), account }), false);
  assert.equal(checkCond(custom('win_under_20min'), { summary: makeSummary({ timeSec: 100 }), account }), false);
});

test('계약 §13.1 custom all_species_win: account speciesWins ≥ 6 (summary 불필요)', () => {
  const rec = { 0: { runs: 1, wins: 1, bestScore: 1, bestTimeSec: 1, bestFloor: 1 } };
  const six = Object.fromEntries(C.SPECIES_IDS.map((id) => [id, rec]));
  const five = Object.fromEntries(C.SPECIES_IDS.slice(0, 5).map((id) => [id, rec]));
  assert.equal(checkCond(custom('all_species_win'), { summary: null, account: acct(makeSave({ records: six })) }), true);
  assert.equal(checkCond(custom('all_species_win'), { summary: null, account: acct(makeSave({ records: five })) }), false);
});

test('계약 §13.1 custom daily_runs_7: account dailyRuns ≥ 7', () => {
  const days = (n) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`2026-12-${String(i + 1).padStart(2, '0')}`, { score: 0, outcome: 'defeat', floor: 1 }]));
  assert.equal(checkCond(custom('daily_runs_7'), { account: acct(makeSave({ daily: days(7) })) }), true);
  assert.equal(checkCond(custom('daily_runs_7'), { account: acct(makeSave({ daily: days(6) })) }), false);
});

test('계약 §13.1 custom codex_coins_full: codexCoins ≥ 콘텐츠 코인 총수, content null 이면 false', async () => {
  const content = await fixtureContent();
  const total = content.listCoins().length; // 픽스처 9
  const coins = content.listCoins().map((c) => c.id);
  const full = acct(makeSave({ codex: { coins, relics: [], items: [], enemies: [], species: [] } }));
  const short = acct(makeSave({ codex: { coins: coins.slice(0, total - 1), relics: [], items: [], enemies: [], species: [] } }));
  assert.equal(checkCond(custom('codex_coins_full'), { account: full, content }), true);
  assert.equal(checkCond(custom('codex_coins_full'), { account: short, content }), false);
  assert.equal(checkCond(custom('codex_coins_full'), { account: full, content: null }), false);
});

test('계약 §13.1 checkCond: run 기반 custom 은 summary null 이면 false', () => {
  const account = acct(makeSave());
  for (const name of ['win_no_bust', 'call_hit_streak_5', 'luck_reach_m60', 'win_pouch_le_8', 'win_under_20min']) {
    assert.equal(checkCond(custom(name), { summary: null, account }), false, name);
  }
});

// ---- evaluateAchievements ----

test('계약 §13.1 evaluateAchievements(픽스처): 조건 참 ∧ 미획득 ID, achievements.json 순', async () => {
  const content = await fixtureContent();
  // ACH_first_flip(run tosses ≥1), ACH_edge_10(run edges ≥10), ACH_house_down(run actsCleared ≥4)
  const summary = makeSummary({ tosses: 30, edges: 10, actsCleared: 4 }, { victory: true });
  assert.deepEqual(evaluateAchievements(content, { summary, save: makeSave() }), ['ACH_first_flip', 'ACH_edge_10', 'ACH_house_down']);
  assert.deepEqual(evaluateAchievements(content, { summary: makeSummary({ tosses: 1, edges: 9 }), save: makeSave() }), ['ACH_first_flip']);
});

test('계약 §13.1 evaluateAchievements: 이미 획득한 업적은 제외', async () => {
  const content = await fixtureContent();
  const summary = makeSummary({ tosses: 30, edges: 10, actsCleared: 4 }, { victory: true });
  const save = makeSave({ achievements: { ACH_edge_10: 123 } });
  assert.deepEqual(evaluateAchievements(content, { summary, save }), ['ACH_first_flip', 'ACH_house_down']);
});

test('계약 §13.1 evaluateAchievements: summary 없음 → run 조건 업적 없음, 입력 불변·JSON', async () => {
  const content = await fixtureContent();
  const save = makeSave({ stats: { ...ZERO_STATS, tosses: 100 } });
  const res = assertNotMutated(save, (s) => evaluateAchievements(content, { summary: null, save: s }));
  assert.deepEqual(res, []);
  assertJsonRoundTrip(res);
});

test('계약 §13.1·§20 #64 evaluateAchievements(실제 30개): 승리 런 요약 → 계정·런 업적 정확한 목록', { skip: !hasRealContent() }, async () => {
  const content = await loadRealContent();
  // 계정 스탯은 이미 누적된 값(applyRunEnd 가 누적 후 평가)
  const save = makeSave({
    stats: { ...ZERO_STATS, runs: 1, wins: 1, tosses: 100, edges: 5, busts: 2, maxStreak: 5, maxTrip: 9 },
    records: { SP_glim: { 2: { runs: 1, wins: 1, bestScore: 2521, bestTimeSec: 1800, bestFloor: 33 } } },
  });
  const summary = makeSummary({
    floors: 33, kills: 40, elites: 7, bosses: 4, actsCleared: 4, tosses: 100, heads: 50, tails: 45, edges: 5, busts: 2,
    maxStreak: 5, maxTrip: 9, calls: 10, callHits: 6, maxCallStreak: 2, maxLuck: 30, minLuck: -10, maxCashoutTrip: 6,
    merges: 1, pouchSize: 18, timeSec: 1800, dose: 2,
  }, { victory: true });
  assert.deepEqual(evaluateAchievements(content, { summary, save }), [
    'ACH_first_flip', 'ACH_first_bust', 'ACH_act1', 'ACH_act2', 'ACH_act3', 'ACH_house_down', 'ACH_edge_1', 'ACH_streak_5',
  ]);
});
