// Rules v2 튜토리얼 문구(데이터). 단계 로직은 steps.js, 여기는 글만 고치면 된다. 보이스: docs/VOICE.md(안내자·해요체·짧게·느낌표는 카드당 하나 이하).
// body 가 함수면 매 틱 계산한다(지금 수치를 끼워 넣는 문구). 길이 한도·금지어는 test/client/tutorial_v2.test.js 가 강제한다.
export const MAX_STEPS_V2 = 12;
/** 한 문장 길이 상한(글자 수). "한 문장 ≤ 20자 안팎" → 문장부호 포함 24 까지 허용. */
export const MAX_SENTENCE = 24;
/** 한 카드 본문 상한(글자 수, 문장 둘까지). */
export const MAX_BODY = 50;

const mult = (m) => (m % 100 === 0 ? `${m / 100}.0` : (m / 100).toFixed(1));

export const COPY_V2 = Object.freeze({
  throw1: { title: '코인을 던져요', body: '코인을 위로 끌어 올려 놓아요.' },
  stack: { title: '판에 쌓여요', body: '던진 코인은 판에 쌓여요. 하나 더 던져요.' },
  heat: { title: '열기와 터짐', body: (bust) => `코인 밑 🔥 숫자만큼 열기가 올라요. 지금 터질 확률은 ${bust}%예요.` },
  burst: { title: '일부러 터뜨려요', body: '불꽃이 많은 코인을 던져요. 연습이라 터져도 안 아파요.' },
  bustDone: { title: '터졌어요', body: '터지면 판이 비고 열기가 0이 돼요. 실전에선 체력도 잃어요.' },
  throw3: { title: '다시 던져요', body: '이번엔 안 터져요. 코인을 던져요.' },
  throw4: { title: '방어 코인도요', body: '방어 코인은 열기를 안 올려요. 열기가 남으면 던질 때마다 터질 수 있어요.' },
  mult: { title: '배수를 봐요', body: (heat, m) => `열기 🔥${heat}라서 피해가 ×${mult(m)}배예요. 높을수록 더 세요.` },
  cashout: { title: '정산!', body: '정산을 눌러요. 판 위의 것이 한꺼번에 들어가요.' },
  intent: { title: '적의 숫자', body: '적 머리 위 숫자만큼 맞아요. 방어가 먼저 막아요.' },
  finish: { title: '연습 끝', body: '연습 전투는 여기서 끝나요. 나머지는 하면서 알려 줘요.' },
  finishToast: '연습 전투는 여기서 끝나요',
  denied: '빛나는 곳만 눌러요',
  deniedCoin: '빛나는 코인을 골라요',
  missDrag: '더 위로 끌어요',
});
