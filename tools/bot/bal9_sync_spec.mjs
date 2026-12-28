// BAL9: curse_spec.json 의 유물 text 를 relics.json 현행 문구로 맞춘다(수치 정본은 relics.json).
import { readFileSync, writeFileSync } from 'node:fs';
const S = 'data/v2/curse_spec.json';
const spec = JSON.parse(readFileSync(S, 'utf8'));
const rel = JSON.parse(readFileSync('data/v2/relics.json', 'utf8')).relics;
let n = 0;
const walk = (o) => {
  if (Array.isArray(o)) return o.forEach(walk);
  if (o && typeof o === 'object') {
    if (typeof o.id === 'string' && o.id.startsWith('REL_') && typeof o.text === 'string') {
      const r = rel.find((x) => x.id === o.id);
      if (r && r.text !== o.text) { o.text = r.text; n++; }
    }
    Object.values(o).forEach(walk);
  }
};
walk(spec);
writeFileSync(S, JSON.stringify(spec, null, 2) + '\n');
console.log('synced', n);
