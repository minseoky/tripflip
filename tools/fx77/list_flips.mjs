// FX77: flip 효과가 있는 코인 목록(면별 target) — 가드 영향 범위 파악용
import fs from 'node:fs';

const coins = JSON.parse(fs.readFileSync(new URL('../../data/v2/coins.json', import.meta.url), 'utf8')).coins;
const walk = (o, out) => {
  if (Array.isArray(o)) o.forEach((x) => walk(x, out));
  else if (o && typeof o === 'object') {
    if (o.op === 'flip') out.push(`${o.target}${o.onlyFace ? `:${o.onlyFace}` : ''}`);
    Object.values(o).forEach((x) => walk(x, out));
  }
};
let n = 0;
for (const c of coins) {
  const out = [];
  walk(c.faces, out);
  if (out.length) { n++; console.log(c.id, out.join(','), c.jackpotEdit?.flip ? 'JE:tails' : ''); }
}
console.log('flip 코인', n);
