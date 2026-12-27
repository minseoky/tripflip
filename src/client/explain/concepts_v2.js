// Rules v2 해설 카드 4장(REDESIGN §8): 열기 · 터짐 · 정산 · 적의 의도. 전투당 1장 상한은 logic.js 의 큐가 지킨다(S1 구조 재사용).
// 카드 본문 = "방금 발생한 건 <what>이야." + " 이건 <rule>" + (tip) — concepts.js 와 같은 모양이라 titleOf·bodyOf·conceptWithInfo 를 그대로 쓴다.
// id 는 v1 과 겹치지 않게 뒤에 2 를 붙인다(settings.tutorialSeen 의 "본 기록"이 규칙마다 따로 남는다).
export const AUTO_IDS_V2 = Object.freeze(['bust2', 'heat2', 'cashout2', 'intent2']);

const BATTLE_V2 = [
  { id: 'bust2', name: '터짐', what: '터짐', rule: '열기가 있는 채로 던지다가 터질 확률에 걸려서, 판 위의 코인이 전부 사라진 일이야.', tip: '던지기 전에 막대의 「터질 확률」을 보고, 크면 멈추고 정산하는 게 실력이야.', target: ['table', 'gauge'], prefer: 'top', prio: 1,
    dyn: (i) => (i && i.pct ? { rule: `열기가 높아서 ${i.pct}% 확률에 걸려, 판 위의 코인이 전부 사라진 일이야.` } : {}) },
  { id: 'heat2', name: '열기', what: '열기 상승', rule: '코인을 던질 때마다 그 면에 적힌 불꽃만큼 오르는 수치야.', tip: '높을수록 정산이 세지고 터질 확률도 커져. 왼쪽 게이지 옆 숫자가 터질 확률이야.', target: ['gauge'], prefer: 'right', prio: 2 },
  { id: 'cashout2', name: '정산', what: '정산', rule: '판 위의 코인 효과를 한꺼번에 내고 턴을 끝내는 일이야.', tip: '열기 배수는 피해에만 곱해지고, 열기는 턴이 바뀌어도 반만 식는 게 규칙이야.', target: ['table', 'cashout'], prefer: 'top', prio: 3 },
  { id: 'intent2', name: '적의 의도', what: '적의 의도', rule: '적 머리 위에 떠 있는, 다음 차례에 적이 할 행동이야.', tip: '공격 숫자만큼 아프니까, 그만큼 방어를 쌓아 둘지 정하는 기준이야.', target: ['enemyIntent'], prefer: 'bottom', prio: 4 },
];

export const CONCEPTS_V2 = Object.freeze(BATTLE_V2.map((c) => Object.freeze({ group: 'battle', ...c })));
export const CONCEPT_BY_ID_V2 = Object.freeze(Object.fromEntries(CONCEPTS_V2.map((c) => [c.id, c])));
