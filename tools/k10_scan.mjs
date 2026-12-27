// K10: data/*.json 의 문자열 필드 중 키워드(사전 이름·별칭)가 든 것을 파일·필드별로 센다. 화면 감사의 "텍스트 출처에 키워드가 나올 수 있는가" 근거.
import { readFileSync, readdirSync } from 'node:fs';
import { createKeywordIndex } from '../src/shared/keywords.js';

const dir = new URL('../data/', import.meta.url);
const kw = createKeywordIndex(JSON.parse(readFileSync(new URL('keywords.json', dir), 'utf8')));
const stat = {};
const walk = (file, v, path) => {
  if (typeof v === 'string') {
    const hits = kw.hits(v);
    const key = `${file}:${path}`;
    const e = stat[key] || (stat[key] = { n: 0, hit: 0, ids: new Set(), ex: '' });
    e.n++;
    if (hits.length) { e.hit++; hits.forEach((h) => e.ids.add(h.id)); if (!e.ex) e.ex = v.slice(0, 40); }
  } else if (Array.isArray(v)) v.forEach((x) => walk(file, x, `${path}[]`));
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(file, x, path ? `${path}.${k}` : k);
};
for (const f of readdirSync(dir)) if (f.endsWith('.json') && f !== 'keywords.json' && !f.startsWith('assets')) walk(f, JSON.parse(readFileSync(new URL(f, dir), 'utf8')), '');
for (const [k, e] of Object.entries(stat)) if (e.hit) console.log(`${k}\t${e.hit}/${e.n}\t${[...e.ids].join(',')}\t${e.ex}`);
