// TERM1 — 플레이어 대면 용어 상수(정본은 data/v2/glossary.json, 사람 설명은 docs/TERMS.md).
// 엔진이 만드는 문구(faceText·조건 변수 이름·더미 이름)는 이 상수에서 조립한다. 여기 한 곳을 바꾸면 생성 문구가 전부 따라온다
// (손으로 쓴 데이터·코드 문구는 tools/term_apply.mjs 의 표로 일괄 치환). test/shared/v2/glossary_terms.test.js 가 glossary.json 과 같은지 확인한다.
// 순수 상수 — fs·import 없음(브라우저·서버·테스트·봇 공용).
export const TERM = Object.freeze({
  /** 던진 코인이 놓이는 자리(키워드 table). 자리를 가리킬 때는 반드시 onTable('판 위') 또는 조사를 붙여 쓴다. */
  table: '판',
  onTable: '판 위',
  /** 이번 턴 던질 수 있는 코인 묶음. 명사 묶음('손 코인') 금지 — inHand('손의') 로 잇는다. */
  hand: '손',
  inHand: '손의',
  /** 판에서 바로 앞에 놓인 코인(뒤집기·복제 대상). '앞 코인' 은 앞면과 헷갈려 금지. */
  prevCoin: '직전 코인',
  /** 면 텍스트·호버 툴팁에서 그 코인 자신. */
  thisCoin: '이 코인',
  drawPile: '뽑을 더미',
  discardPile: '버린 더미',
  vanishPile: '소멸 더미',
  pouch: '주머니',
  mult: '배수',
  run: '런',
  combat: '전투',
});

/** 면 텍스트의 변수(scale.by) 이름 — 조사·위치어를 붙인 형태만. */
export const SOURCE_TERM = Object.freeze({
  tableCount: `${TERM.onTable} 코인 수`,
  handSize: `${TERM.inHand} 코인 수`,
  cursesOnTable: `${TERM.table}의 저주`,
});
