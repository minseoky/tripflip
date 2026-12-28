// FX32: createCoinRefs 로 data/v2 전체 문구에서 코인 이름 참조를 전수 목록화한다(docs/playtest/FIXES.md ## FX32 의 수치 정본).
// 사용: node tools/fx32/scan_refs.mjs [--all]  — 파일별 개수·문맥별 개수·샘플. --all 이면 코인 면 문구까지 전부 출력.
import fs from 'node:fs';
import { createCoinRefs } from '../../src/shared/coinrefs.js';

const ROOT = new URL('../../', import.meta.url);
const rd = (f) => JSON.parse(fs.readFileSync(new URL(f, ROOT), 'utf8'));
const coins = rd('data/v2/coins.json').coins;
const refs = createCoinRefs(coins);
const SKIP = ['coin_pool_spec.json', 'job_spec.json', 'glossary.json', 'curse_spec.json', 'status_spec.json'];
const files = fs.readdirSync(new URL('data/v2/', ROOT)).filter((f) => f.endsWith('.json') && !SKIP.includes(f));
const hits = [];
const walk = (v, path, file) => {
  if (typeof v === 'string') {
    if (/\.(name|id|art|icon|species|unlock)$/.test(path)) return;
    for (const h of refs.spans(v)) hits.push({ file, path, ctx: h.ctx, id: h.coinId, at: v.slice(Math.max(0, h.start - 8), h.end + 8) });
  } else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${path}[${i}]`, file));
  else if (v && typeof v === 'object') for (const k of Object.keys(v)) walk(v[k], `${path}.${k}`, file);
};
for (const f of files) walk(rd(`data/v2/${f}`), '', f.replace('.json', ''));
const by = (k) => hits.reduce((a, h) => ((a[h[k]] = (a[h[k]] || 0) + 1), a), {});
console.log('files', JSON.stringify(by('file')));
console.log('ctx', JSON.stringify(by('ctx')));
console.log('coins', Object.keys(by('id')).length, 'hits', hits.length);
const show = process.argv.includes('--all') ? hits : hits.filter((h) => h.file !== 'coins');
for (const h of show) console.log(`${h.file}${h.path} [${h.ctx}] ${h.id} …${h.at}…`);
