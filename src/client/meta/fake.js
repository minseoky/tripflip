// QA·테스트용 가짜 런 요약/런(결과 씬 디버그 주입). 실제 게임 경로에서는 쓰지 않는다.
import { computeScore } from '../../shared/score.js';
import { createRun } from '../../shared/run.js';

/** RunSummary 모양의 가짜 값. over 로 덮어쓸 수 있다. */
export function fakeSummary(content, { victory = true, speciesId = 'SP_glim', dose = 0, daily = null, over = {}, stats = {} } = {}) {
  const st = {
    floors: victory ? 33 : 14, kills: victory ? 38 : 15, elites: victory ? 6 : 2, bosses: victory ? 4 : 1, actsCleared: victory ? 4 : 1,
    tosses: victory ? 214 : 96, heads: victory ? 109 : 44, tails: victory ? 97 : 49, edges: victory ? 8 : 3, busts: victory ? 2 : 5, maxStreak: victory ? 7 : 4,
    maxTrip: 9, calls: 40, callHits: 22, maxCallStreak: 4, maxLuck: 30, minLuck: -10, maxCashoutTrip: 8, allHeads5: 0, allTails5: 0, merges: 1,
    oneTurnBoss: 0, fullHpBoss: 0, timeMs: victory ? 1743000 : 812000,
    victory: victory ? 1 : 0, pouchSize: 18, timeSec: victory ? 1743 : 812, dose, doseWin: victory ? dose : -1, ...stats,
  };
  const hp = victory ? 41 : 0;
  const gold = victory ? 133 : 47;
  const score = computeScore({ kills: st.kills, elites: st.elites, bosses: st.bosses, floors: st.floors, hp, gold, edges: st.edges, maxStreak: st.maxStreak, victory, timeSec: st.timeSec, dose }, content.constants);
  const species = content.getSpecies(speciesId);
  return {
    outcome: victory ? 'victory' : 'defeat', victory, speciesId, dose, daily, act: victory ? 4 : 2, floors: st.floors, actFloor: victory ? 7 : 2, hp, maxHp: species.maxHp, gold,
    timeSec: st.timeSec, pouchSize: st.pouchSize, relics: [species.relic, 'REL_pattern_book'].filter((r) => content.getRelic(r)), stats: st, score, ...over,
  };
}

/** 코인 몇 개가 든 가짜 종료 런(도감 등록 시험): createRun 으로 만든 뒤 outcome/screen 만 바꾼다. */
export function fakeRun(content, { victory = true, speciesId = 'SP_glim', dose = 0, extraCoins = [], daily = null } = {}) {
  const { run } = createRun(content, { seed: 12345, speciesId, dose, daily });
  const cards = [...run.pouch.cards];
  extraCoins.forEach((id, i) => cards.push({ inst: 900 + i, id, up: { H: 0, T: 0 } }));
  return { ...run, pouch: { ...run.pouch, cards }, outcome: victory ? 'victory' : 'defeat', screen: 'over' };
}
