// BAL8: eee217e(BAL3 직후)에 없던 코인 — 희귀도·종족별 수와 목록
import { readFileSync } from 'node:fs';
const L = (p) => JSON.parse(readFileSync(p, 'utf8')).coins;
const o = new Set(L('out/bal8/old/coins.json').map((c) => c.id));
const n = L('data/v2/coins.json');
const by = {};
for (const c of n) { const k = `${o.has(c.id) ? 'old' : 'NEW'}:${c.rarity}:${c.species ?? 'shared'}`; by[k] = (by[k] ?? 0) + 1; }
console.log(by);
console.log(n.filter((c) => !o.has(c.id) && c.rarity !== 'curse').map((c) => c.id).join(' '));
console.log('old 중 값이 바뀐 코인:', n.filter((c) => o.has(c.id) && JSON.stringify({ ...c, text: 0 }) !== JSON.stringify({ ...L('out/bal8/old/coins.json').find((x) => x.id === c.id), text: 0 })).length);
