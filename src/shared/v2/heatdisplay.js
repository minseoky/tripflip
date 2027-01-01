// FX82: 오르는 열기 표기의 단일 기준. 한 토스에서 열기는 면 열기(face.heat)와 즉시 효과 heat op 두 경로로 오르고,
// 둘은 같은 상한·noHeat 를 받으며 사이에 터짐 판정이 없어 합계로 보여 줘도 결과가 같다 — 그래서 면 문구 접두 "🔥n" 은 그 합이다.
// 합산 대상은 즉시 효과 최상위의 무조건·양수 heat op 뿐(조건 안·선택·payout·음수·비례는 제외 — 그 자리에서 "🔥n" 으로 쓴다).

/** 접두에 합쳐 표시하는 즉시 heat op 인가. */
export const isPrefixHeatOp = (e) => !!e && e.op === 'heat' && Number.isFinite(e.n) && e.n > 0 && !e.scale && !e.cond && (e.target === undefined || e.target === 'player');

/** 면 문구 접두 "🔥n" 의 n: 면 열기 + 무조건 즉시 heat op 합. face 는 {heat, instant}. */
export function displayHeatFor(face) {
  const f = face || {};
  let n = f.heat > 0 ? f.heat : 0;
  for (const e of f.instant || []) if (isPrefixHeatOp(e)) n += e.n;
  return n;
}

const HEAT_LEAD = /^🔥\d+\s*/u;
const HEAT_WORD_SEG = /^열기 \+\d+$/u;
const SEP = ' · ';

/**
 * 면 문구 text 를 표시 열기 n 에 맞춘다: 옛 접두 제거 → 최상위 "열기 +n" 토막 삭제 → n>0 이면 "🔥n " 접두.
 * 조건·분기 안의 "열기 +n" 은 "🔥n" 으로 바꾼다. 멱등.
 */
export function heatDisplayText(text, n) {
  const body = String(text ?? '').replace(HEAT_LEAD, '');
  const kept = body.split(SEP).filter((s) => !HEAT_WORD_SEG.test(s)).join(SEP).replace(/열기 \+(\d+)/gu, '🔥$1');
  if (!(n > 0)) return kept;
  return kept ? `🔥${n} ${kept}` : `🔥${n}`;
}
