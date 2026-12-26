// 업적 평가 — 계약 §13.1, GDD §8.3.
import { RUN_STATS, ACCOUNT_STATS, CUSTOM_CONDS, SAVE_STAT_KEYS } from './constants.js';

export { RUN_STATS, ACCOUNT_STATS, CUSTOM_CONDS };

export function accountStats(save) {
  const out = {};
  for (const k of SAVE_STAT_KEYS) out[k] = save.stats?.[k] ?? 0;
  let speciesWins = 0;
  for (const doses of Object.values(save.records ?? {})) {
    if (Object.values(doses).some((r) => r.wins >= 1)) speciesWins++;
  }
  out.speciesWins = speciesWins;
  out.dailyRuns = Object.keys(save.daily ?? {}).length;
  out.codexCoins = save.codex?.coins?.length ?? 0;
  out.codexRelics = save.codex?.relics?.length ?? 0;
  return out;
}

const CMP = {
  '<': (a, b) => a < b,
  '<=': (a, b) => a <= b,
  '==': (a, b) => a === b,
  '>=': (a, b) => a >= b,
  '>': (a, b) => a > b,
  '!=': (a, b) => a !== b,
};

// 이름 → (st: summary.stats, acc: accountStats, ctx) => bool. 런 기반은 summary 가 있을 때만 호출된다.
const RUN_CUSTOM = {
  win_no_bust: (st) => st.victory > 0 && st.busts === 0,
  call_hit_streak_5: (st) => st.maxCallStreak >= 5,
  all_tails_cashout_5: (st) => st.allTails5 >= 1,
  all_heads_cashout_5: (st) => st.allHeads5 >= 1,
  luck_reach_60: (st) => st.maxLuck >= 60,
  luck_reach_m60: (st) => st.minLuck <= -60,
  run_merges_3: (st) => st.merges >= 3,
  win_pouch_le_8: (st) => st.victory > 0 && st.pouchSize <= 8,
  win_pouch_ge_30: (st) => st.victory > 0 && st.pouchSize >= 30,
  boss_kill_turn_1: (st) => st.oneTurnBoss >= 1,
  win_dose_5: (st) => st.doseWin >= 5,
  win_dose_10: (st) => st.doseWin >= 10,
  win_under_20min: (st) => st.victory > 0 && st.timeSec <= 1200,
  boss_kill_full_hp: (st) => st.fullHpBoss >= 1,
};
const ACCOUNT_CUSTOM = {
  all_species_win: (acc) => acc.speciesWins >= 6,
  daily_runs_7: (acc) => acc.dailyRuns >= 7,
  codex_coins_full: (acc, content) => content != null && acc.codexCoins >= content.listCoins().length,
};

export function checkCond(cond, { summary = null, account, content = null }) {
  if (cond.custom !== undefined) {
    if (ACCOUNT_CUSTOM[cond.custom]) return ACCOUNT_CUSTOM[cond.custom](account, content);
    if (RUN_CUSTOM[cond.custom]) return summary ? RUN_CUSTOM[cond.custom](summary.stats) : false;
    return false;
  }
  const cmp = CMP[cond.op];
  if (!cmp) return false;
  let v;
  if (cond.scope === 'account') v = account[cond.stat];
  else if (summary) v = summary.stats[cond.stat];
  if (v === undefined) return false;
  return cmp(v, cond.value);
}

export function evaluateAchievements(content, { summary = null, save }) {
  const account = accountStats(save);
  return content
    .listAchievements()
    .filter((a) => !(a.id in save.achievements) && checkCond(a.cond, { summary, account, content }))
    .map((a) => a.id);
}
