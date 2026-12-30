// K5 메타 순수 모델: 도감 목록·완성률·업적 진행도·통계·결과 점수·정산·업적 토스트 감시.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadRealContent } from '../helpers/content_loader.js';
import { createSave, validateSave } from '../../src/shared/save.js';
import {
  buildCodex, completion, filterEntries, chunkRows, groupChoices, achProgress, speciesRates, statsSummary, fmtTime, fmtNum,
  scoreRows, resultStatCells, newRecords, countUp, codexGains, CODEX_TABS,
} from '../../src/client/meta/model.js';
import { settleRun, liveAchievements } from '../../src/client/meta/settle.js';
import { installAchievementWatcher } from '../../src/client/meta/achwatch.js';
import { fakeSummary, fakeRun } from '../../src/client/meta/fake.js';

const content = await loadRealContent();
const fresh = () => createSave({ nick: 't', now: 1000 });

test('buildCodex: 모든 탭이 콘텐츠 수와 같고, 새 세이브에서 시작 종족의 시작 코인·유물만 발견 상태', () => {
  const save = fresh();
  const counts = { coins: content.listCoins().length, relics: content.listRelics().length, items: content.listItems().length, enemies: content.listEnemies().length, species: content.listSpecies().length, events: 0, achievements: content.listAchievements().length };
  for (const t of CODEX_TABS) assert.equal(buildCodex(content, save, t.id).length, counts[t.id], t.id);
  const coins = buildCodex(content, save, 'coins');
  const jab = coins.find((c) => c.id === 'BAS_jab');
  assert.equal(jab.discovered, true);
  const rare = coins.find((c) => c.id === 'RAR_golden_edge');
  assert.equal(rare.discovered, false);
  assert.equal(rare.locked, true);
  assert.equal(rare.lockText, ''); // ST4: 진엔딩 전엔 잠금 조건 비노출(뒤엔 st4_hide_ladder 테스트가 검증)
  assert.equal(buildCodex(content, save, 'enemies').filter((e) => e.discovered).length, 0);
});

test('completion·filterEntries: 미발견은 이름 검색에서 제외, 그룹·발견 필터', () => {
  const save = fresh();
  const coins = buildCodex(content, save, 'coins');
  const c = completion(coins);
  assert.equal(c.total, content.listCoins().length);
  assert.ok(c.found > 0 && c.found < c.total);
  assert.equal(c.pct, Math.floor((c.found * 100) / c.total));
  assert.equal(filterEntries(coins, { query: '잽' }).length, 1);
  assert.equal(filterEntries(coins, { query: '황금' }).length, 0);
  assert.ok(filterEntries(coins, { group: 'rare' }).every((e) => e.rarity === 'rare'));
  assert.ok(filterEntries(coins, { seen: 'missing' }).every((e) => !e.discovered));
  assert.equal(completion([]).pct, 0);
  assert.deepEqual(chunkRows([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
  assert.ok(groupChoices('coins').length === 10) // 전체 + 희귀도 5 + 저주 타이밍 4 (D3);
});

test('achProgress: 누적 스탯 진행도·커스텀 진행도·측정 불가는 null', () => {
  const save = fresh();
  save.stats.tosses = 0;
  const flip = content.getAchievement('ACH_first_flip');
  assert.deepEqual(achProgress(content, save, flip), { cur: 0, target: 1, pct: 0, done: false });
  const s5 = content.getAchievement('ACH_streak_5');
  save.stats.maxStreak = 3;
  assert.equal(achProgress(content, save, s5).pct, 60);
  assert.equal(achProgress(content, save, content.getAchievement('ACH_act2')), null);
  save.achievements.ACH_act2 = 5;
  assert.equal(achProgress(content, save, content.getAchievement('ACH_act2')).done, true);
  const all = content.getAchievement('ACH_all_species');
  assert.equal(achProgress(content, save, all).target, 6);
});

test('통계 집계: 종족별 승률·앞면률·일일 기록', () => {
  const save = fresh();
  save.records.SP_glim = { 0: { runs: 3, wins: 1, bestScore: 100, bestTimeSec: 10, bestFloor: 5 }, 1: { runs: 1, wins: 1, bestScore: 300, bestTimeSec: 9, bestFloor: 9 } };
  const r = speciesRates(save, content.listSpecies());
  const g = r.find((x) => x.id === 'SP_glim');
  assert.deepEqual([g.runs, g.wins, g.rate, g.bestScore], [4, 2, 50, 300]);
  assert.equal(r.find((x) => x.id === 'SP_moog').rate, 0);
  Object.assign(save.stats, { runs: 4, wins: 2, heads: 30, tails: 60, edges: 10 });
  save.daily['2026-12-01'] = { score: 500, outcome: 'victory', floor: 30 };
  save.daily['2026-12-02'] = { score: 100, outcome: 'defeat', floor: 5 };
  const s = statsSummary(save);
  assert.deepEqual([s.winRate, s.headRate, s.edgeRate, s.dailyRuns, s.dailyWins, s.dailyBest], [50, 30, 10, 2, 1, 500]);
  assert.equal(fmtTime(65), '1:05');
  assert.equal(fmtTime(3725), '1:02:05');
  assert.equal(fmtNum(1234567), '1,234,567');
});

test('결과 모델: 점수 행 합이 base, 카운트업 경계, 신기록 비교', () => {
  const sum = fakeSummary(content, { victory: true, dose: 2 });
  const rows = scoreRows(sum);
  assert.equal(rows.length, 9);
  assert.equal(rows.reduce((a, r) => a + r.value, 0), sum.score.base);
  assert.equal(resultStatCells(sum).length, 6);
  assert.equal(countUp(100, 0), 0);
  assert.equal(countUp(100, 30), 100);
  assert.ok(countUp(100, 10) > 33);
  const save = fresh();
  assert.deepEqual(newRecords(save, sum), { first: true, score: true, time: true, floor: true });
  save.records.SP_glim = { 2: { runs: 1, wins: 1, bestScore: sum.score.total, bestTimeSec: sum.timeSec - 5, bestFloor: sum.floors } };
  assert.deepEqual(newRecords(save, sum), { first: false, score: false, time: false, floor: false });
});

test('settleRun: 기록·통계·업적·해금·도감 병합 + 세이브 검증 통과 + 이중 정산 방지(run=null)', () => {
  const save = fresh();
  const run = fakeRun(content, { victory: true, extraCoins: ['COM_cool_breeze'].filter((id) => content.hasCoin(id)) });
  const sum = fakeSummary(content, { victory: true, dose: 0 });
  const res = settleRun(content, save, sum, { run, now: 5000 });
  assert.ok(validateSave(res.save).ok, JSON.stringify(validateSave(res.save).errors));
  assert.equal(res.save.run, null);
  assert.equal(res.save.stats.runs, 1);
  assert.equal(res.save.stats.wins, 1);
  assert.equal(res.save.unlocks.doseMax, 1);
  assert.equal(res.save.unlocks.daily, true);
  assert.ok(res.achievements.includes('ACH_first_flip'));
  assert.ok(res.unlocked.some((u) => u.type === 'species' && u.id === 'SP_echo'), '하우스 격파 → 에코 해금');
  assert.ok(res.save.codex.coins.includes('BAS_jab'));
  assert.ok(res.save.codex.species.includes('SP_glim'));
  assert.ok(res.gains.coins.includes('BAS_jab'));
  assert.equal(res.records.score, true);
  const again = settleRun(content, res.save, sum, { run: null, now: 6000 });
  assert.equal(again.gains.coins.length, 0, '이미 등록된 도감은 새로 등록되지 않는다');
});

test('codexGains: 새것만, 엘리트 키는 쉼표로 분리', () => {
  const save = fresh();
  const run = fakeRun(content);
  run.seenElites = ['EL_x,EN_slime_slot'];
  const g = codexGains(save, run, fakeSummary(content));
  assert.ok(g.enemies.includes('EN_slime_slot'));
  save.codex.species.push('SP_glim');
  assert.equal(codexGains(save, run, fakeSummary(content)).species.length, 0);
});

test('liveAchievements·감시자: 진행 중 런에서 만족한 업적을 한 번만 토스트', () => {
  const save = fresh();
  save.story.clears.major = 3; // ST4: 진엔딩 전에는 토스트가 없다(st4_hide_ladder 가 검증)
  const run = fakeRun(content);
  run.outcome = null;
  run.screen = 'map';
  run.stats = { ...run.stats, bosses: 1 };
  assert.ok(liveAchievements(content, save, run).includes('ACH_act1'));
  assert.deepEqual(liveAchievements(content, save, { ...run, outcome: 'victory' }), []);
  const toasts = [];
  const sfx = [];
  const st = { save, commitRun: () => true };
  const ctx = { content, state: st, ui: { toast: (m) => toasts.push(m) }, audio: { playSfx: (n) => sfx.push(n) } };
  const off = installAchievementWatcher(ctx);
  st.commitRun(run);
  st.commitRun(run);
  assert.equal(toasts.filter((m) => m.includes('버섯 달 탈출')).length, 1);
  assert.ok(sfx.includes('sfx_achievement'));
  assert.equal(installAchievementWatcher(ctx), off, '중복 설치 없음');
  off();
});

test('일일 도전 남은 시간·해금 카드 순서(종족·코인·유물 → 업적 → 도감 요약)', async () => {
  const { untilReset } = await import('../../src/client/scenes/daily.js');
  assert.equal(untilReset(Date.UTC(2026, 11, 27, 23, 59, 59)), '00:00:01');
  assert.equal(untilReset(Date.UTC(2026, 11, 27, 0, 0, 0)), '24:00:00');
  const { buildUnlockCards } = await import('../../src/client/meta/unlockcards.js');
  const res = settleRun(content, fresh(), fakeSummary(content, { victory: true }), { run: fakeRun(content), now: 9000 });
  const cards = buildUnlockCards(content, res);
  const types = cards.map((c) => c.type);
  assert.ok(types.indexOf('species') >= 0 && types.indexOf('species') < types.indexOf('ach'));
  assert.equal(types[types.length - 1], 'codex');
  assert.ok(cards.every((c) => typeof c.title === 'string' && c.title.length > 0));
});
