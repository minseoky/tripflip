// 키워드 사전 싱글턴(클라이언트): main.js 가 부팅 때 data/keywords.json 을 넣고, 툴팁·카드·도움말이 kwIndex() 로 읽는다.
// 사전이 없으면(테스트·부팅 전) 빈 인덱스라 강조·패널이 그냥 생략된다.
// FX32: 코인 이름 참조(setCoinRefs)가 켜지면 같은 인덱스가 코인 이름 구간('coin:<ID>')도 돌려준다 — 키워드와 같은 경로(밑줄·패널)를 탄다.
import { createKeywordIndex } from '../../shared/keywords.js';
import { createCoinRefs } from '../../shared/coinrefs.js';
import { setNoBreakWords } from '../text.js';

let raw = [];
let coinRefs = null; // createCoinRefs 결과
let provider = null; // { view(id) → content.coinView 결과 }
let index = createKeywordIndex([]);
let epoch = 0;

const rebuild = () => {
  epoch += 1;
  index = createKeywordIndex(raw, coinRefs);
  setNoBreakWords(index.list.filter((k) => k.scan !== false || k.category === 'status').flatMap((k) => [k.name, ...(k.aliases || [])])); // FX45: 키워드 낱말은 줄바꿈이 쪼개지 않는다
  return index;
};

export function setKeywords(r) { raw = r; return rebuild(); }
/** 코인 이름 참조 켜기/끄기. coins = [{id,name,rarity}]|null, view = (coinId) => content.coinView(...) 결과. */
export function setCoinRefs(coins, view = null) {
  coinRefs = coins && coins.length ? createCoinRefs(coins) : null;
  provider = coinRefs && view ? { view } : null;
  return rebuild();
}
export const kwIndex = () => index;
/** 인덱스가 바뀔 때마다 오르는 번호 — 줄바꿈 캐시 키에 쓴다. */
export const kwEpoch = () => epoch;
export const coinRefProvider = () => provider;
