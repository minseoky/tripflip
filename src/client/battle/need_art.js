// 전투 진입 때 "기다려서 받을" 코인 에셋: 몸체 + 이번 주머니 코인의 두 면 엠블럼. 나머지 코인은 기다리지 않고 뒤에서 받는다(ART1).
// 순수 함수 — 전투 씬(v1·v2)이 같이 쓴다. 코인 ID → 에셋 ID 규칙은 coinrender.emblemAssetId 와 같다.
import { emblemAssetId } from '../coinrender.js';

/** run.pouch.cards 의 코인이면 true 를 주는 술어(coin_body* 는 항상 true). */
export function pouchCoinFilter(run) {
  const ids = new Set();
  const cards = (run && run.pouch && run.pouch.cards) || [];
  for (const c of cards) for (const f of ['H', 'T']) ids.add(emblemAssetId(c.id, f));
  return (assetId) => assetId.startsWith('coin_body') || ids.has(assetId);
}
