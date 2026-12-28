// BAL8: 종족 시작 주머니 전/후 비교(out/bal8/old/species.json = eee217e, data/v2/species.json = 현재)
import { readFileSync } from 'node:fs';
const load = (p) => JSON.parse(readFileSync(p, 'utf8'));
const find = (j) => (Array.isArray(j) ? j : j.species ?? Object.values(j));
const a = find(load('out/bal8/old/species.json'));
const b = find(load('data/v2/species.json'));
for (const s of b) {
  const o = a.find((x) => x.id === s.id);
  const keys = Object.keys(s).filter((k) => /pouch|start/i.test(k));
  console.log(s.id, keys.join(','));
  for (const k of keys) {
    console.log('  now:', JSON.stringify(s[k]));
    console.log('  old:', JSON.stringify(o?.[k]));
  }
}
