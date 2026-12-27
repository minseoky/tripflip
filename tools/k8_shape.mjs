// K8: data/*.json 의 문자열 필드 경로 목록(구조 파악용).
import { readFileSync } from 'node:fs';

const files = ['coins', 'relics', 'items', 'enemies', 'bosses', 'events', 'species', 'achievements', 'flavor', 'lore', 'acts'];
for (const f of files) {
  const j = JSON.parse(readFileSync(new URL(`../data/${f}.json`, import.meta.url), 'utf8'));
  const paths = new Map();
  const walk = (v, p) => {
    if (typeof v === 'string') { if (/[가-힣]/.test(v)) paths.set(p, (paths.get(p) || 0) + 1); } else if (Array.isArray(v)) v.forEach((x) => walk(x, `${p}[]`));
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, `${p}.${/^[A-Za-z_]+\d*$/.test(k) && p.split('.').length > 2 ? '*' : k}`);
  };
  walk(j, f);
  console.log(f, [...paths].map(([p, n]) => `${p}(${n})`).join(' '));
}
