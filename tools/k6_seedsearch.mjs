// K6: 튜토리얼 시나리오가 성립하는 combat 시드를 찾는다. 사용: node tools/k6_seedsearch.mjs [시작 [끝]]
import { loadRealContent } from '../test/helpers/content_loader.js';
import { simulate } from '../src/client/tutorial/scenario.js';

const content = await loadRealContent();
const from = Number(process.argv[2] || 1);
const to = Number(process.argv[3] || 200000);
const fails = {};
let found = 0;
for (let s = from; s < to && found < 5; s++) {
  const r = simulate(content, s);
  if (r.ok) { found++; console.log('OK', s, JSON.stringify({ hands: r.hands, enemyAfterT1: r.enemyAfterT1, hpAfterT2: r.hpAfterT2 })); } else fails[r.why] = (fails[r.why] || 0) + 1;
}
console.log('실패 분포', JSON.stringify(fails));
