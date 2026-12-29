// BAL11: 방어(block) 연산이 큰 코인 목록 — 사용: node tools/bal11_blocks.mjs
import { readFileSync } from 'node:fs';
const d = JSON.parse(readFileSync('data/v2/coins.json', 'utf8'));
const list = Array.isArray(d) ? d : d.coins ?? Object.values(d);
const rows = [];
const walk = (o, f) => { if (o && typeof o === 'object') { f(o); for (const v of Object.values(o)) walk(v, f); } };
for (const c of list) {
  const bl = [];
  walk(c, (o) => { if ((o.op === 'block' || o.type === 'block') && typeof o.n === 'number') bl.push(o.n); else if (o.op === 'block' && typeof o.amount === 'number') bl.push(o.amount); });
  if (bl.length) rows.push([c.id, c.rarity, bl.join(','), JSON.stringify(c.heads ?? c.faces ?? '').slice(0, 0)]);
}
rows.sort((a, b) => Math.max(...b[2].split(',').map(Number)) - Math.max(...a[2].split(',').map(Number)));
for (const r of rows.slice(0, 30)) console.log(r.join('\t'));
console.log(rows.length, 'coins');
const first = list[0];
console.log(JSON.stringify(first).slice(0, 600));
