// FX47-4: 적·보스 데이터에서 행동(moves)의 effect 연산 종류를 센다. 예고(intentView.parts)가 다뤄야 할 종류 목록 확인용.
import { readFileSync } from 'node:fs';
const CMP = new Set(['>=', '<=', '==', '<', '>', '!=']);
const count = {};
const walk = (o, where) => {
  if (Array.isArray(o)) o.forEach((x) => walk(x, where));
  else if (o && typeof o === 'object') {
    if (typeof o.op === 'string' && !CMP.has(o.op)) {
      const k = o.op + (o.target ? '@' + o.target : '');
      if (!count[k]) count[k] = new Set();
      count[k].add(where);
    }
    for (const v of Object.values(o)) walk(v, where);
  }
};
for (const f of ['enemies', 'bosses']) {
  const j = JSON.parse(readFileSync(`data/v2/${f}.json`, 'utf8'));
  for (const d of Object.values(j)[0]) {
    for (const mv of Object.values(d.moves ?? {})) walk(mv.effects, f);
    for (const [k, v] of Object.entries(d)) if (k !== 'moves') walk(v, f + ':' + k);
  }
}
for (const [k, v] of Object.entries(count)) console.log(k, [...v].join(','));
