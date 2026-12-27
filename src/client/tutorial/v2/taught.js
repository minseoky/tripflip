// v2 튜토리얼을 끝까지 하면, 거기서 이미 배운 것을 "본 것" 으로 기록한다: 첫 판에 같은 해설 카드가 또 뜨지 않게(열기·터짐·정산·의도),
// 도움말 용어 사전에서 그 키워드가 밝아지게. 건너뛰기에는 적용하지 않는다.
import { AUTO_IDS_V2 } from '../../explain/concepts_v2.js';
import { kwIndex } from '../../keywords/index.js';
import { COPY_V2 } from './copy.js';

/** 문구의 활용형("터지면·터졌어요")은 사전 이름("터짐")과 글자가 달라 탐지가 못 잡는다 — 배운 핵심 용어는 id 로 직접 적는다. */
export const TAUGHT_KEYWORDS = Object.freeze(['coin', 'table', 'heat', 'mult', 'bust', 'cashout', 'block', 'intent_attack']);

/** 튜토리얼에서 배운 키워드 id: 직접 적은 것 + 문구에서 탐지된 것(순수; 사전이 비어 있으면 앞의 것만). */
export function taughtKeywordIds() {
  const ids = new Set(TAUGHT_KEYWORDS);
  const texts = [];
  for (const v of Object.values(COPY_V2)) {
    if (typeof v === 'string') texts.push(v);
    else if (v && typeof v.body === 'string') texts.push(v.body);
    else if (v && typeof v.body === 'function') texts.push(v.body(3, 140), v.body(10));
  }
  for (const t of texts) for (const h of kwIndex().hits(t)) ids.add(h.id);
  return [...ids];
}

export function markTaught(ctx) {
  const ex = ctx && ctx.explain;
  if (!ex) return;
  for (const id of AUTO_IDS_V2) { try { if (!ex.seen(id)) ex.mark(id); } catch { /* 저장 실패해도 진행 */ } }
  try { ex.noteKeywords(taughtKeywordIds()); } catch { /* 무시 */ }
}
