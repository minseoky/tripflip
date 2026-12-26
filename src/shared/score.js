// 점수 — 계약 §15, RULES §13.5.
import { DEFAULT_CONSTANTS } from './constants.js';

function badArg(msg) {
  const e = new Error(msg);
  e.code = 'BAD_ARG';
  return e;
}

export function computeScore(input, K = DEFAULT_CONSTANTS) {
  const { kills = 0, elites = 0, bosses = 0, floors = 0, hp = 0, gold = 0, edges = 0, maxStreak = 0, victory = false, timeSec = 0, dose = 0 } = input ?? {};
  const nums = { kills, elites, bosses, floors, hp, gold, edges, maxStreak, timeSec };
  for (const [k, v] of Object.entries(nums)) {
    if (!Number.isInteger(v) || v < 0) throw badArg(`computeScore: ${k} 는 0 이상의 정수여야 한다`);
  }
  if (!Number.isInteger(dose) || dose < 0 || dose > 10) throw badArg('computeScore: dose 는 0~10 정수여야 한다');

  const S = K.SCORE;
  const parts = {
    kills: kills * S.kill,
    elites: elites * S.elite,
    bosses: bosses * S.boss,
    floors: floors * S.floor,
    hp: hp * S.hpMul,
    gold: Math.floor(gold / S.goldDiv),
    edges: edges * S.edge,
    streak: maxStreak * S.streak,
    time: victory ? Math.floor(Math.max(0, S.timeBase - timeSec) / S.timeDiv) : 0,
  };
  const base = Object.values(parts).reduce((a, b) => a + b, 0);
  const mult = 10 + dose;
  return { total: Math.floor((base * mult) / 10), base, mult, parts };
}
