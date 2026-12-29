// Rules v2 해설 카드 4장(REDESIGN §8): 열기 · 터짐 · 정산 · 적의 의도. 전투당 1장 상한은 logic.js 의 큐가 지킨다(S1 구조 재사용).
// 카드 본문 = rule + (tip), 해요체(TXT1c: 접두 "방금 발생한 건 …" 삭제, 제목은 개념 이름만 — concepts.js 의 c.v2 분기). bodyOf·conceptWithInfo 는 그대로 쓴다.
// id 는 v1 과 겹치지 않게 뒤에 2 를 붙인다(settings.tutorialSeen 의 "본 기록"이 규칙마다 따로 남는다).
export const AUTO_IDS_V2 = Object.freeze(['bust2', 'heat2', 'cashout2', 'intent2']);

const BATTLE_V2 = [
  { id: 'bust2', name: '터짐', what: '터짐', rule: '열기가 남은 채 던지면 터질 수 있어요. 터지면 판 위의 코인이 전부 사라져요.', tip: '던지기 전에 손 위 막대의 터질 확률을 봐요.', target: ['table', 'gauge'], prefer: 'top', prio: 1,
    dyn: (i) => (i && i.pct ? { rule: `${i.pct}% 확률에 걸렸어요. 판 위의 코인이 전부 사라졌어요.` } : {}) },
  { id: 'heat2', name: '열기', what: '열기 상승', rule: '던질 때마다 면의 🔥 숫자만큼 올라요.', tip: '높을수록 정산이 세지고 터질 확률도 커져요. 왼쪽 게이지 옆 숫자가 터질 확률이에요.', target: ['gauge'], prefer: 'right', prio: 2 },
  { id: 'cashout2', name: '정산', what: '정산', rule: '판 위의 코인 효과를 한꺼번에 내고 턴을 끝내요.', tip: '배수는 피해와 방어에 곱해요. 열기는 턴이 바뀌면 3 줄어서 8 이 5 가 돼요.', target: ['table', 'cashout'], prefer: 'top', prio: 3 },
  { id: 'intent2', name: '적의 의도', what: '적의 의도', rule: '적 머리 위 숫자는 다음 차례에 받을 피해예요.', tip: '그만큼 방어를 쌓으면 막아요.', target: ['enemyIntent'], prefer: 'bottom', prio: 4 },
];

export const CONCEPTS_V2 = Object.freeze(BATTLE_V2.map((c) => Object.freeze({ group: 'battle', v2: true, ...c })));
export const CONCEPT_BY_ID_V2 = Object.freeze(Object.fromEntries(CONCEPTS_V2.map((c) => [c.id, c])));
