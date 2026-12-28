// 코인 이름 표기(FX35, 순수): 이름 문자열은 그대로 두고 표시 계층에서만 강화 접미(+/++)와 합성 마크(◆)를 붙인다.
// 규칙: 강화 0면 = 없음 / 한 면 = '+' / 두 면 = '++'. 합성은 접미와 별개로 이름 앞 ◆ (합성은 엔진이 양면 강화를 같이 걸므로 항상 ◆ 이름++).
export const MERGE_MARK = '◆';
export const NAME_RULE_LINE = '강화한 코인은 이름 뒤에 +, 양면이면 ++. 합성한 코인은 이름 앞에 ◆';

const upOf = (view, f) => !!(view && view.faces && view.faces[f] && view.faces[f].up) || !!(view && view.up && view.up[f] === 1);

/** view(content.coinView 결과) → { base, suffix:''|'+'|'++', merged, faces:['H'?,'T'?], state } */
export function coinDisplayName(view) {
  const faces = ['H', 'T'].filter((f) => upOf(view, f));
  const suffix = faces.length >= 2 ? '++' : faces.length === 1 ? '+' : '';
  const merged = !!(view && view.merged);
  const state = merged ? '합성' : faces.length >= 2 ? '양면 강화' : faces[0] === 'H' ? '강화 앞면' : faces[0] === 'T' ? '강화 뒷면' : '';
  return { base: view ? view.name : '', suffix, merged, faces, state };
}

/** 평문(안내 문장·로그·토스트용): "◆ 이름++". */
export function coinNameText(view) {
  const d = coinDisplayName(view);
  return `${d.merged ? `${MERGE_MARK} ` : ''}${d.base}${d.suffix}`;
}

/**
 * 폭 안에 맞추기: 접미와 마크는 보존하고 이름 쪽만 줄임표로 줄인다.
 * measure(text) → 폭, markW = 마크가 차지하는 폭(합성일 때만 계산). 반환 { base, suffix, merged, truncated }.
 */
export function fitCoinName(view, maxWidth, measure, markW = 0) {
  const d = coinDisplayName(view);
  const room = (maxWidth ?? Infinity) - measure(d.suffix) - (d.merged ? markW : 0);
  if (measure(d.base) <= room) return { base: d.base, suffix: d.suffix, merged: d.merged, truncated: false };
  const cs = Array.from(d.base);
  while (cs.length > 1 && measure(`${cs.join('')}…`) > room) cs.pop();
  return { base: `${cs.join('')}…`, suffix: d.suffix, merged: d.merged, truncated: true };
}
