// FX76: 코인 면에 쓰인 op·target·조건 변수 집계(전수 점검 설계용).
import { readFileSync } from 'node:fs';
const coins = JSON.parse(readFileSync(new URL('../../data/v2/coins.json', import.meta.url), 'utf8')).coins;
const ops = new Map();
const conds = new Map();
const add = (m, k, id) => { if (!m.has(k)) m.set(k, new Set()); m.get(k).add(id); };
function walk(list, id) {
  for (const e of list || []) {
    const key = `${e.op}${e.target ? `:${e.target}` : ''}${e.status ? `:${e.status}` : ''}${e.from ? `:from=${e.from}` : ''}${e.scale ? ':scale' : ''}`;
    add(ops, key, id);
    if (e.op === 'if') { add(conds, JSON.stringify(e.cond), id); walk(e.then, id); walk(e.else, id); }
    if (e.op === 'repeat') walk(e.effects, id);
  }
}
let n = 0;
for (const c of coins) {
  if ((c.jackpot ?? 2) === 0) continue;
  n++;
  for (const f of ['H', 'T']) {
    walk(c.faces[f].instant, c.id); walk(c.faces[f].payout, c.id);
    if (c.up?.[f]) { walk(c.up[f].instant, c.id); walk(c.up[f].payout, c.id); }
  }
}
console.log('coins jackpot>0:', n, 'rarity curse:', coins.filter((c) => c.rarity === 'curse').length);
for (const [k, s] of [...ops].sort((a, b) => b[1].size - a[1].size)) console.log(String(s.size).padStart(4), k, s.size <= 6 ? [...s].join(',') : '');
console.log('--- conds');
for (const [k, s] of [...conds].sort((a, b) => b[1].size - a[1].size)) console.log(String(s.size).padStart(4), k, s.size <= 5 ? [...s].join(',') : '');
