// FX24-5: 적·보스 행동(moves) 구성요소 전수 — 어떤 op 가 있고 의도 칩이 무엇을 보여 주는지.
import fs from 'node:fs';
const ops = new Map();
const combos = new Map();
for (const f of ['enemies', 'bosses']) {
  const j = JSON.parse(fs.readFileSync(`data/v2/${f}.json`, 'utf8'));
  const list = j.enemies ?? j.bosses ?? j;
  for (const e of list) {
    for (const [name, mv] of Object.entries(e.moves ?? {})) {
      const here = new Set();
      const walk = (l) => { for (const x of l ?? []) { const k = x.op + (x.target ? `:${x.target}` : '') + (x.op === 'apply' ? `:${x.status}` : ''); here.add(k); ops.set(x.op, (ops.get(x.op) ?? 0) + 1); if (x.then) walk(x.then); if (x.else) walk(x.else); if (x.effects) walk(x.effects); } };
      walk(mv.effects);
      const key = [...here].sort().join(' + ');
      if (!combos.has(key)) combos.set(key, []);
      combos.get(key).push(`${e.id}.${name}`);
    }
  }
}
console.log([...ops.entries()]);
for (const [k, v] of combos) console.log(v.length, '|', k, '|', v.slice(0, 2).join(', '));
