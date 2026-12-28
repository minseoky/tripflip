import { statusExplainer, findGrants } from '../../src/client/keywords/status_explain.js';
import { carryHeat } from '../../src/shared/v2/index.js';
for (const [k, n, side] of [['blessed', 3], ['jinx', 1], ['weak', 2], ['vulnerable', 1, 'enemy'], ['melt', 3], ['ember', 2], ['strength', 2], ['spikes', 3], ['blessed', 6]]) {
  const x = statusExplainer(k, n, { side, coinBase: 60, heat: 6, carryHeat: (h, e) => carryHeat(h, e) });
  console.log(x.head, '|', x.text.join(' | '));
}
console.log(findGrants('🔥1 축복 1 · 적 약화 2 · 모든 적 용해 4 · 힘 1'));
