// K8: 문자열 필드의 실제 예시 출력(경로별 3개).
import { readFileSync } from 'node:fs';

for (const f of process.argv.slice(2)) {
  const j = JSON.parse(readFileSync(new URL(`../data/${f}.json`, import.meta.url), 'utf8'));
  const ex = new Map();
  const walk = (v, p) => {
    if (typeof v === 'string') { if (/[가-힣]/.test(v)) { const a = ex.get(p) || []; if (a.length < 3) a.push(v); ex.set(p, a); } } else if (Array.isArray(v)) v.forEach((x) => walk(x, `${p}[]`));
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, `${p}.${k.length > 18 || /^[a-z_]+\d?$/.test(k) && p.includes('moves') ? '*' : k}`);
  };
  walk(j, f);
  for (const [p, a] of ex) console.log(p, JSON.stringify(a));
}
