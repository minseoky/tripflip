import fs from 'fs';
const d = JSON.parse(fs.readFileSync('data/v2/coins.json', 'utf8'));
const keys = new Map();
let top = 0, nested = 0;
function walk(l, depth, id) {
  for (const e of l || []) {
    if (e.op === 'heat') {
      const k = Object.keys(e).sort().join(',');
      keys.set(k, (keys.get(k) || 0) + 1);
      if (depth) nested++; else top++;
      if (depth || e.n <= 0) console.log(depth ? 'nested' : 'nonpos', id, JSON.stringify(e));
    }
    if (e.op === 'if') { walk(e.then, 1, id); walk(e.else, 1, id); }
    else for (const k of ['then', 'else', 'body']) if (e[k]) walk(e[k], 1, id);
  }
}
for (const c of d.coins) for (const g of [c.faces, c.up]) for (const k of ['H', 'T']) {
  const f = g && g[k];
  if (!f) continue;
  walk(f.instant, 0, c.id + k);
  walk(f.payout, 0, c.id + k + 'p');
}
console.log([...keys], top, nested);
