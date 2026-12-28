// 코인 전략 태그·직업 코인 표시 모델(D4, docs/JOB_COINS_V2.md §6) — 순수. 아이콘 그리기는 gfx/stratchip.js.
// 태그 9종 이름·색(trip32 인덱스)·종족 색·툴팁 문구·주머니 점유율 막대·"지금 이 덱의 방향" 한 줄을 만든다.
import { josa } from './josa.js';
import { STRAT_TAGS } from '../shared/v2/constants.js';

/** 태그 → { name, ci(trip32 색 인덱스) }. 색이 비슷한 쌍(연속/잭팟·복제/방어·태그 보라 둘)은 아이콘 모양으로 구분한다(gfx/stratchip.js). */
export const STRAT_META = Object.freeze({
  heat: Object.freeze({ name: '열기', ci: 24 }),
  streak: Object.freeze({ name: '연속', ci: 27 }),
  jackpot: Object.freeze({ name: '잭팟', ci: 28 }),
  clone: Object.freeze({ name: '복제', ci: 14 }),
  block: Object.freeze({ name: '방어', ci: 12 }),
  status: Object.freeze({ name: '상태', ci: 17 }),
  draw: Object.freeze({ name: '뽑기', ci: 10 }),
  tails: Object.freeze({ name: '뒷면', ci: 21 }),
  curse: Object.freeze({ name: '저주', ci: 20 }),
});
export const stratName = (tag) => STRAT_META[tag]?.name ?? String(tag);

/** 종족 → 직업 표지 별 색(trip32 인덱스). */
export const SPECIES_STAR = Object.freeze({ SP_glim: 27, SP_moog: 24, SP_carapace: 13, SP_zizi: 17, SP_null: 20, SP_echo: 9 });
export const speciesStarColor = (speciesId) => SPECIES_STAR[speciesId] ?? 28;

export const MARK_TIP = '내 덱 방향이에요. 조금 더 자주 나와요';
export const HELP_LINE = '주머니에 많은 전략의 코인이 조금 더 자주 나와요. 다른 전략도 항상 나와요.';

/** 코인 뷰 → 표시할 태그 칩 목록 [{tag, primary}]. v1 뷰·strat 없는 뷰는 []. */
export function stratChips(view) {
  const s = Array.isArray(view?.strat) ? view.strat.filter((t) => STRAT_META[t]) : [];
  return s.slice(0, 2).map((tag, i) => ({ tag, primary: i === 0 }));
}

/** 툴팁 한 줄 `전략: 열기 · 방어(보조)`. */
export function stratTipText(view) {
  const c = stratChips(view);
  return c.length ? `전략: ${c.map((x) => stratName(x.tag) + (x.primary ? '' : '(보조)')).join(' · ')}` : '';
}

/** 직업 코인 툴팁 `직업 코인 · 무그의 불장난꾼`(view.jobInfo = { species, speciesName, name }). */
export function jobTipText(view) {
  const j = view?.job ? view.jobInfo : null;
  return j ? `직업 코인 · ${j.speciesName}의 ${j.name}` : '';
}

/** 점유율 → 막대 구간 [{tag, share}] (고정 태그 순서, 0 제외). */
export function shareSegments(share) {
  return STRAT_TAGS.filter((t) => (share[t] ?? 0) > 0.0005).map((tag) => ({ tag, share: share[tag] }));
}

/** 상위 n 태그 [{tag, pct}] — pct 는 반올림 정수(0 제외, 큰 순·동률은 태그 순서). */
export function topShares(share, n = 3) {
  return STRAT_TAGS.map((tag, i) => ({ tag, i, v: share[tag] ?? 0 }))
    .filter((x) => Math.round(x.v * 100) > 0)
    .sort((a, b) => b.v - a.v || a.i - b.i)
    .slice(0, n)
    .map((x) => ({ tag: x.tag, pct: Math.round(x.v * 100) }));
}

/** 막대 아래 작은 글씨 `열기 58% · 방어 27% · 뽑기 7%`. 비면 ''. */
export const topSharesText = (share, n = 3) => topShares(share, n).map((x) => `${stratName(x.tag)} ${x.pct}%`).join(' · ');

/**
 * "지금 이 덱의 방향" 한 줄(해요체, 24자 안).
 * 지배(점유율 ≥ dominantShare) → `열기 쪽으로 기울었어요`, 최대 25~40% → `열기가 조금 많아요`, 그 밖 → `아직 방향이 없어요`.
 * 종족 직업군 태그면 뒤에 `(불장난꾼)`.
 */
export function directionLine(share, { dominantShare = 0.4, jobClasses = [], empty = false } = {}) {
  if (empty) return '아직 방향이 없어요';
  let top = null;
  for (const t of STRAT_TAGS) if (top === null || (share[t] ?? 0) > (share[top] ?? 0) + 1e-9) top = t;
  const v = share[top] ?? 0;
  const jc = jobClasses.find((j) => j.tag === top);
  const suffix = jc ? ` (${jc.name})` : '';
  if (v >= dominantShare - 1e-9) return `${stratName(top)} 쪽으로 기울었어요${suffix}`;
  if (v >= 0.25) return `${josa(stratName(top), '이/가')} 조금 많아요${suffix}`;
  return '아직 방향이 없어요';
}
