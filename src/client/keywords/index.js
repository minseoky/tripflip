// 키워드 사전 싱글턴(클라이언트): main.js 가 부팅 때 data/keywords.json 을 넣고, 툴팁·카드·도움말이 kwIndex() 로 읽는다.
// 사전이 없으면(테스트·부팅 전) 빈 인덱스라 강조·패널이 그냥 생략된다.
import { createKeywordIndex } from '../../shared/keywords.js';

let index = createKeywordIndex([]);

export function setKeywords(raw) { index = createKeywordIndex(raw); return index; }
export const kwIndex = () => index;
