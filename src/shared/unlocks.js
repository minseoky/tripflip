// 해금 파생·런 종료 정산 — 계약 §13.2, GDD §8.2·§8.3.
import { evaluateAchievements } from './achievements.js';
import { recordDaily } from './daily.js';
import { addCodex } from './save.js';

const clone = (v) => JSON.parse(JSON.stringify(v));

// 콘텐츠 순서를 따르고, 콘텐츠에 없는 ID(저장분·보상)는 뒤에 붙인다.
function ordered(contentIds, wanted) {
  const set = new Set(wanted);
  const out = contentIds.filter((id) => set.has(id));
  for (const id of wanted) if (!out.includes(id)) out.push(id);
  return out;
}

function unionKeep(base, extra) {
  const out = [...base];
  for (const x of extra) if (!out.includes(x)) out.push(x);
  return out;
}

export function computeUnlocks(content, save) {
  const earned = new Set(Object.keys(save.achievements));
  const rewards = { species: [], coin: [], relic: [], avatar: [], title: [] };
  for (const a of content.listAchievements()) {
    if (earned.has(a.id) && a.reward && rewards[a.reward.type]) rewards[a.reward.type].push(a.reward.id);
  }
  const gated = (item) => !item.unlock?.ach || earned.has(item.unlock.ach);
  const has = (list) => (id) => list.includes(id);

  const species = content.listSpecies().filter((s) => !s.unlock?.ach || earned.has(s.unlock.ach) || has(save.unlocks.species)(s.id)).map((s) => s.id);
  const coinIds = content.listCoins().map((c) => c.id);
  const relicIds = content.listRelics().map((r) => r.id);
  const gatedCoins = content.listCoins().filter((c) => c.unlock?.ach && gated(c)).map((c) => c.id);
  const gatedRelics = content.listRelics().filter((r) => r.unlock?.ach && gated(r)).map((r) => r.id);

  return {
    species: ordered(content.listSpecies().map((s) => s.id), unionKeep(species, [...save.unlocks.species, ...rewards.species])),
    coins: ordered(coinIds, unionKeep(save.unlocks.coins, [...gatedCoins, ...rewards.coin])),
    relics: ordered(relicIds, unionKeep(save.unlocks.relics, [...gatedRelics, ...rewards.relic])),
    avatars: unionKeep(save.unlocks.avatars, rewards.avatar),
    titles: unionKeep(save.unlocks.titles, rewards.title),
    doseMax: save.unlocks.doseMax,
    daily: save.unlocks.daily,
  };
}

export function isSpeciesUnlocked(content, save, id) {
  return computeUnlocks(content, save).species.includes(id);
}

export function runUnlocks(content, save) {
  const { coins, relics } = computeUnlocks(content, save);
  return { coins, relics };
}

export function applyRunEnd(content, save, summary, { now }) {
  const before = save.unlocks;
  let s = clone(save);
  const st = summary.stats;

  // ① records
  const doseKey = String(summary.dose);
  const recs = (s.records[summary.speciesId] ??= {});
  const rec = (recs[doseKey] ??= { runs: 0, wins: 0, bestScore: 0, bestTimeSec: null, bestFloor: 0 });
  rec.runs += 1;
  if (summary.victory) {
    rec.wins += 1;
    rec.bestTimeSec = rec.bestTimeSec === null ? summary.timeSec : Math.min(rec.bestTimeSec, summary.timeSec);
  }
  if (!summary.abandoned) { // 포기한 런은 최고 기록(점수·층)에 넣지 않는다(HW-14)
    rec.bestScore = Math.max(rec.bestScore, summary.score.total);
    rec.bestFloor = Math.max(rec.bestFloor, summary.floors);
  }

  // ② stats
  const ss = s.stats;
  ss.runs += 1;
  if (summary.victory) ss.wins += 1;
  for (const k of ['tosses', 'heads', 'tails', 'edges', 'busts', 'calls', 'callHits', 'kills']) ss[k] += st[k] ?? 0;
  ss.gold += summary.gold;
  ss.playSec += summary.timeSec;
  ss.maxStreak = Math.max(ss.maxStreak, st.maxStreak ?? 0);
  ss.maxTrip = Math.max(ss.maxTrip, st.maxTrip ?? 0);

  // ③ daily
  if (summary.daily) s = recordDaily(s, summary.daily, { score: summary.score.total, outcome: summary.outcome, floor: summary.floors });

  // ④⑤ 해금 플래그
  s.unlocks.daily = true;
  if (summary.victory) s.unlocks.doseMax = Math.max(s.unlocks.doseMax, Math.min(10, summary.dose + 1));

  // ⑥ 업적(계정 스탯은 누적 후 평가)
  const achievements = evaluateAchievements(content, { summary, save: s });
  for (const id of achievements) s.achievements[id] = now;

  // ⑧ codex (⑦ 보다 먼저 해도 해금 계산과 무관)
  s = addCodex(s, { relics: summary.relics ?? [], species: [summary.speciesId] });

  // ⑦ 해금 갱신
  const after = computeUnlocks(content, s);
  const unlocked = [];
  const TYPE = { species: 'species', coins: 'coin', relics: 'relic', avatars: 'avatar', titles: 'title' };
  for (const [key, type] of Object.entries(TYPE)) {
    for (const id of after[key]) if (!before[key].includes(id)) unlocked.push({ type, id });
  }
  s.unlocks = after;

  // ⑨
  s.run = null;
  s.updatedAt = now;
  return { save: s, achievements, unlocked };
}

export function codexSeen(save, seen) {
  return addCodex(save, seen);
}
