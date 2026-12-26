// 전투 setup 팩토리 (계약서 §7.2, §17). 픽스처 콘텐츠 기준.
import { FIXTURE_IDS } from './fixtures.js';

// ids → [{inst:"c1", id, upgraded:false}, ...]. upgradedIdx 에 든 인덱스는 upgraded:true.
export function makeDeckInstances(ids, { upgradedIdx = [] } = {}) {
  return ids.map((id, i) => ({ inst: `c${i + 1}`, id, upgraded: upgradedIdx.includes(i) }));
}

// 기본: seed 12345, DECK_tinfoil 12장, 적 EN_tuna_man 1명, 유물 없음, hp 70/70, cardPool = CORE 풀. 얕은 병합.
export function makeSetup(overrides = {}) {
  return {
    seed: 12345,
    kind: 'normal',
    player: { hp: 70, maxHp: 70 },
    deck: makeDeckInstances(FIXTURE_IDS.deckCards),
    enemies: ['EN_tuna_man'],
    relics: [],
    cardPool: [...FIXTURE_IDS.poolCore],
    ...overrides,
  };
}
