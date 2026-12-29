// FX61: 조건부 면 문구 "조건이면 성공 혹은 실패" 의 경계 찾기(순수·서버/클라이언트/테스트 공용).
// 조건 끝말은 이면·하면·있으면·순서면·일 때 중 하나이고 바로 뒤에 공백이 온다. '뒷면 2연속이면' 의 '뒷면' 이 끝말로 오인되지 않게
// 끝말 목록은 '면' 단독을 넣지 않는다(조건 문구는 migrate.js condEnding 이 위 말들로만 맺는다).
export const COND_END = /(?:이면|하면|있으면|순서면|일 때)(?= )/;
export const ELSE_SEP = ' 혹은 ';

const HEAT_RE = /^🔥\d+\s*/u;

/**
 * 면 문구를 쪼갠다. 조건이 없으면 null.
 * { heat: '🔥3 '|'' , pre: '무조건 효과'|'', cond: '연속 2 이상이면', good: '피해 10', els: '피해 5'|null }
 */
export function splitCondFace(text) {
  let t = String(text || '');
  const hm = HEAT_RE.exec(t);
  const heat = hm ? hm[0] : '';
  t = t.slice(heat.length);
  const m = COND_END.exec(t);
  if (!m) return null;
  const end = m.index + m[0].length;
  let head = t.slice(0, end);
  const tail = t.slice(end + 1);
  let pre = '';
  const dot = head.lastIndexOf(' · ');
  if (dot >= 0) { pre = head.slice(0, dot); head = head.slice(dot + 3); }
  const oi = tail.indexOf(ELSE_SEP);
  return { heat, pre, cond: head, good: oi < 0 ? tail : tail.slice(0, oi), els: oi < 0 ? null : tail.slice(oi + ELSE_SEP.length) };
}

export const isCondFace = (text) => splitCondFace(text) !== null;
