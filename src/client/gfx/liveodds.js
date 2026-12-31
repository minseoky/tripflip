// 전투 중 확률 표기 모델(FX79, 순수): 손패 코인 호버·한 번 탭·두 번 탭(선택)·Shift 상세·막대가 모두 이 한 함수의 값을 쓴다.
// live = 엔진 coinChances(= 토스가 실제로 쓰는 tossChances)의 { pH, pJ }. 코인 정의 기본값(heads·jackpot, 합성·상태 반영 전)과 다른 숫자만 bold=true.
// 정수화는 faceOddsPct 한 곳(앞·잭팟 반올림, 뒤 = 100 − 앞 − 잭팟 → 합 100). 전투 밖(live 없음)은 기본값 그대로·볼드 없음.
import { faceOddsPct } from '../../shared/toss.js';

/** 코인 정의 기본값의 정수 % {H,T,E}. */
export const basePct = (view) => faceOddsPct(view.heads, view.jackpot ?? 2);

/** { pct:{H,T,E}, bold:{H,T,E}, live:boolean }. live 가 없으면 기본값·볼드 없음. */
export function oddsMarks(view, live = null) {
  const base = basePct(view);
  if (!live || live.pH == null) return { pct: base, bold: { H: false, T: false, E: false }, live: false };
  const pct = faceOddsPct(live.pH, live.pJ ?? live.pE ?? 0);
  return { pct, bold: { H: pct.H !== base.H, T: pct.T !== base.T, E: pct.E !== base.E }, live: true };
}

/** 굵게(픽셀 글꼴 대응): 같은 글자를 오른쪽으로 1px 어긋나게 한 번 더 그린다. 가로 폭은 1px 늘어난다. */
export function drawBoldText(g, drawText, text, x, y, opts, bold) {
  const r = drawText(g, text, x, y, opts);
  if (bold) drawText(g, text, x + 1, y, { ...opts, shadow: false, outline: false });
  return r;
}
