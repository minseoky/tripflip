// E1 성능 점검: 전투 1판 평균(퍼저 정책) · tossOdds 평균
import { loadV2, v2Raw, makeV2Setup, makePouchV2, startV2, fuzzBattle, V2_IDS, seededPicker } from '../test/helpers/v2.js';

const V = await loadV2();
const C = V.createContent(v2Raw());
const meta = seededPicker(7);
let t0 = performance.now();
const N = 300;
for (let n = 0; n < N; n++) {
  const setup = makeV2Setup({
    seed: 100 + n, pouch: makePouchV2(Array.from({ length: 10 }, () => meta.pick(V2_IDS.coins))), enemies: ['EN_slime_slot', 'EN_hitter'],
  });
  fuzzBattle(V, C, setup, 9 + n, { maxActions: 150 });
}
console.log('battle avg ms', ((performance.now() - t0) / N).toFixed(2));
const s = startV2(V, C, { relics: ['REL_ember_core', 'REL_laser'] });
t0 = performance.now();
const M = 500;
for (let i = 0; i < M; i++) V.tossOdds(C, s, { inst: s.hand[0].inst });
console.log('tossOdds avg ms', ((performance.now() - t0) / M).toFixed(3));
