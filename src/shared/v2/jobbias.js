// 코인 등장 보정(D4, docs/JOB_COINS_V2.md §5) — 주머니의 전략 태그 점유율에 따라 같은 희귀도 안의 후보 가중치를 살짝 기울인다.
// 순수·결정론. v1(rulesVersion≠2)·`jobBias.enabled:false` 면 coinBias 가 null → 호출부는 기존 g.pick 경로 그대로.
import { STRAT_TAGS, JOB_BIAS } from './constants.js';

export { STRAT_TAGS, JOB_BIAS };

const EPS = 1e-9;
const stratOf = (content, id) => content.getCoin(id).strat ?? [];
const idOf = (x) => (typeof x === 'string' ? x : x.id);

/** 병합된 설정(상수 기본값 + tuning.jobBias). content.jobBias 가 없으면 기본값. */
export const jobBiasConfig = (content) => content.jobBias ?? JOB_BIAS;

/** 점유율 {태그: 0..1} — 합 1. 주 태그 1 · 보조 태그 secondaryWeight. cards = run.pouch.cards 또는 id[]. 비면 전부 1/9. */
export function tagShare(content, cards, cfg = jobBiasConfig(content)) {
  const sum = Object.fromEntries(STRAT_TAGS.map((t) => [t, 0]));
  let denom = 0;
  for (const card of cards) {
    const [p, s] = stratOf(content, idOf(card));
    if (!p) continue;
    sum[p] += 1;
    denom += 1;
    if (s) { sum[s] += cfg.secondaryWeight; denom += cfg.secondaryWeight; }
  }
  return Object.fromEntries(STRAT_TAGS.map((t) => [t, denom > 0 ? sum[t] / denom : 1 / STRAT_TAGS.length]));
}

/** 지배 태그: 점유율 최대(동률이면 STRAT_TAGS 앞쪽), dominantShare 이상일 때만. */
export function dominantTag(share, cfg = JOB_BIAS) {
  let best = null;
  for (const t of STRAT_TAGS) if (best === null || share[t] > share[best] + EPS) best = t;
  return best !== null && share[best] >= cfg.dominantShare - EPS ? best : null;
}

/** 직업군 태그 중 점유율이 작은 쪽(같으면 null). */
export function underTag(content, speciesId, share) {
  const jcs = speciesId ? content.getSpecies(speciesId).jobClasses : null;
  if (!jcs || jcs.length !== 2) return null;
  const [a, b] = jcs.map((j) => j.tag);
  if (Math.abs(share[a] - share[b]) <= EPS) return null;
  return share[a] < share[b] ? a : b;
}

/** run → 보정 객체. 보정을 끄거나 v2 가 아니면 null. */
export function coinBias(content, run) {
  if (content.rulesVersion !== 2) return null;
  const cfg = content.jobBias;
  if (!cfg || !cfg.enabled) return null;
  const share = tagShare(content, run.pouch.cards, cfg);
  const dominant = dominantTag(share, cfg);
  const under = underTag(content, run.speciesId, share);
  const k = cfg.actScale[run.act] ?? 1;
  const neutral = 1 / STRAT_TAGS.length;
  const S = (id) => {
    const [p, s] = stratOf(content, id);
    if (!p) return neutral;
    return (share[p] + (s ? cfg.secondaryWeight * share[s] : 0)) / (1 + (s ? cfg.secondaryWeight : 0));
  };
  const mult = (id) => {
    const c = content.getCoin(id);
    if (c.rarity === 'curse' || !stratOf(content, id).length) return 1;
    let m = Math.min(cfg.HIGH, Math.max(cfg.LOW, 1 + cfg.A * k * (S(id) - neutral)));
    if (under !== null && stratOf(content, id)[0] === under) m = Math.max(m, cfg.classFloor);
    return m;
  };
  const weight = (id) => Math.round(1000 * mult(id));
  const mark = (id) => content.getCoin(id).rarity !== 'curse' && mult(id) >= cfg.markThreshold - EPS;
  const prim = (id) => stratOf(content, id)[0] ?? null;
  return { cfg, share, dominant, under, k, S, mult, weight, mark, prim };
}

/**
 * 후보 중 1장 — 난수 1개(g.pick 과 소비 동일). free = 묶음의 자유 슬롯, prev = 같은 묶음에서 앞서 뽑힌 id[].
 * bias 가 null 이면 현행 g.pick. 자유 슬롯은 보정 없이 균등이되, 앞 슬롯이 전부 지배 태그였으면 비지배 후보에서 고른다.
 */
export function pickBiased(g, cands, bias, { free = false, prev = [] } = {}) {
  if (!bias) return g.pick(cands);
  if (free && bias.cfg.freeSlot) {
    if (bias.dominant !== null && prev.length > 0 && prev.every((id) => bias.prim(id) === bias.dominant)) {
      const rest = cands.filter((id) => bias.prim(id) !== bias.dominant);
      const list = rest.length ? rest : cands;
      return list[Math.floor(g.next() * list.length)];
    }
    return g.pick(cands);
  }
  return cands[g.weighted(cands.map((id) => bias.weight(id)))];
}

/** 보상·상점 마커용: id 배열(문자열이 아닌 묶음 항목은 false). */
export const marksOf = (bias, list) => list.map((x) => Boolean(bias) && typeof x === 'string' && bias.mark(x));
