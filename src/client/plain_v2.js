// 쉬운 말 변환(KID2 TOP9, 순수): 보상·상점 코인 줄과 보스 카드에 나오는 적 상태·징크스 전문용어를 풀어 쓴다.
// 데이터(`data/v2`)와 엔진은 그대로 두고 화면에 나가는 글만 바꾼다. 용어 사전(키워드 패널)은 원문 낱말을 기준으로 하므로, 이 변환을 거친 줄은 낱말 밑줄이 줄어든다.
const pct = (n) => Number(n) * 10;
const RULES = [
  [/모든 적 용해 (\d+)/g, (m, n) => `모든 적 체력 −${n}(턴마다 줄어듦)`],
  [/적 용해 (\d+)/g, (m, n) => `적 체력 −${n}(턴마다 줄어듦)`],
  [/모든 적 약화 (\d+)/g, '모든 적 공격 ×0.75'],
  [/적 약화 (\d+)/g, '적 공격 ×0.75'],
  [/모든 적 취약 (\d+)/g, '모든 적이 받는 피해 ×1.5'],
  [/적 취약 (\d+)/g, '적이 받는 피해 ×1.5'],
  [/징크스 (\d+)/g, (m, n) => `내 앞면 확률 −${pct(n)}%p`],
  [/축복 (\d+)/g, (m, n) => `내 앞면 확률 +${pct(n)}%p`],
];

/** 코인 면 문구·보스 줄의 전문용어를 쉬운 말로. 바꿀 게 없으면 그대로 돌려준다. */
export function plainText(text) {
  let s = String(text == null ? '' : text);
  for (const [re, to] of RULES) s = s.replace(re, to);
  return s;
}

/** 보스 카드 "징크스 1 → 탈피 후 2" → "내 앞면 확률 −10%p → 탈피 후 −20%p"(뒤따르는 단독 숫자도 퍼센트로). */
export function plainVibe(text) {
  const s = plainText(text);
  return s.replace(/(내 앞면 확률 ([−+])\d+%p) → ([^\d]*)(\d+)(?![\d%])/, (m, a, sign, mid, n) => `${a} → ${mid}${sign}${pct(n)}%p`);
}
