// BAL8: 12c8357 대비 현재 relics.json — 기존 유물 중 수치(modifiers·effects·kind)가 바뀐 것과 신규 유물 수·등급 분포
import { readFileSync } from 'node:fs';
const L = (p) => JSON.parse(readFileSync(p, 'utf8')).relics;
const o = L('out/bal8/old/relics.json');
const n = L('data/v2/relics.json');
const strip = (r) => { const { text, flavor, name, art, rarity, ...rest } = r; return JSON.stringify(rest); };
for (const r of o) {
  const c = n.find((x) => x.id === r.id);
  if (!c) { console.log('삭제', r.id); continue; }
  if (strip(r) !== strip(c)) console.log('변경', r.id, c.rarity, '\n   old', strip(r), '\n   new', strip(c));
}
const cnt = {};
for (const r of n) { const k = `${o.some((x) => x.id === r.id) ? 'old' : 'NEW'}:${r.kind}:${r.rarity ?? 'common'}`; cnt[k] = (cnt[k] ?? 0) + 1; }
console.log(cnt);
const rar = {};
for (const r of n.filter((x) => o.some((y) => y.id === x.id))) rar[r.rarity ?? 'common'] = [...(rar[r.rarity ?? 'common'] ?? []), r.id];
console.log('기존 유물의 현재 등급', JSON.stringify(rar));
