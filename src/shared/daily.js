// 일일 시드 도전 — 계약 §14, GDD §8.4.
import { fnv1a32, createRng } from './rng.js';

export function dateKey(nowMs) {
  return new Date(nowMs).toISOString().slice(0, 10);
}

export function dailySeed(date) {
  return fnv1a32('daily|' + date);
}

export function dailySetup(content, date) {
  const seed = dailySeed(date);
  const r = createRng(seed);
  const candidates = content.listSpecies().filter((s) => !s.unlock || !s.unlock.ach);
  const speciesId = candidates[r.int(0, candidates.length - 1)].id;
  const dose = r.int(0, 3);
  return { date, seed, speciesId, dose };
}

export function dailyStatus(save, date) {
  const record = save.daily[date] ?? null;
  return { attempted: record !== null || save.run?.daily === date, record };
}

export function canStartDaily(save, date) {
  if (!save.unlocks.daily) return { ok: false, reason: 'locked' };
  if (dailyStatus(save, date).attempted) return { ok: false, reason: 'attempted' };
  if (save.run != null) return { ok: false, reason: 'runActive' };
  return { ok: true, reason: null };
}

export function recordDaily(save, date, { score, outcome, floor }) {
  if (save.daily[date]) return save;
  return { ...save, daily: { ...save.daily, [date]: { score, outcome, floor } } };
}

export function dailyHistory(save) {
  return Object.keys(save.daily)
    .sort()
    .reverse()
    .map((date) => ({ date, ...save.daily[date] }));
}
